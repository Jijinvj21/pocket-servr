package expo.modules.hostshare

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaExtractor
import android.media.MediaMetadataRetriever
import android.media.ThumbnailUtils
import android.os.Build
import android.util.Size
import java.io.ByteArrayOutputStream
import android.media.MediaFormat
import android.os.StatFs
import android.webkit.MimeTypeMap
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.io.RandomAccessFile
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import kotlin.concurrent.thread

/**
 * Minimal read-only HTTP/1.1 file server (same protocol as server/agent/agent.js):
 *   GET /list            -> [[relPath, size, mtimeMs], ...] of the phone's shared storage
 *   GET /file?rel=...    -> file bytes, with Range support (video seeking)
 *   GET /stat            -> {name, storage}
 *   GET /thumb?rel=&size -> small JPEG made on the phone (Android thumbnail APIs; EXIF/HEIC aware)
 *   GET /keyframes?rel=  -> keyframe times (s) about every 6 s, from the container's seek index
 *                           (MediaExtractor seeks: ~1-3 s for a long movie, instead of the server
 *                           reading the whole file over Wi-Fi)
 * Only LAN/loopback clients presenting the secret token are answered; paths are confined to
 * the storage root (canonical path check), and nothing is ever written or deleted.
 */
class FileServer(
  private val port: Int,
  private val token: String,
  root: File,
  private val hostName: String,
  private val battery: () -> Pair<Int, Boolean>,
) {
  private data class Client(val ip: String, var name: String, var platform: String, var lastSeen: Long)
  private val clientMap = ConcurrentHashMap<String, Client>()

  /** Phones that used the session key in the last 2 minutes (shown on the host screen). */
  fun clients(): List<Map<String, Any>> {
    val now = System.currentTimeMillis()
    return clientMap.values.filter { now - it.lastSeen < 120_000 }.sortedByDescending { it.lastSeen }
      .map { mapOf("ip" to it.ip, "name" to it.name, "platform" to it.platform, "lastSeen" to it.lastSeen.toDouble()) }
  }

  private val root: File = root.canonicalFile
  private val pool = Executors.newFixedThreadPool(12)
  private var socket: ServerSocket? = null
  @Volatile private var listCache: String? = null
  @Volatile private var listAt = 0L

  fun start() {
    val s = ServerSocket()
    s.reuseAddress = true
    s.bind(InetSocketAddress(port))
    socket = s
    thread(isDaemon = true, name = "pms-accept") {
      while (!s.isClosed) {
        val client = try { s.accept() } catch (e: Exception) { break }
        pool.execute { handle(client) }
      }
    }
  }

  fun stop() {
    try { socket?.close() } catch (e: Exception) {}
    pool.shutdownNow()
  }

  private fun handle(client: Socket) {
    client.use { sock ->
      try {
        sock.soTimeout = 30_000
        val input = sock.getInputStream()
        val out = BufferedOutputStream(sock.getOutputStream(), 64 * 1024)
        val head = readHead(input) ?: return
        val lines = head.split("\r\n")
        val parts = lines.first().split(" ")
        val method = parts.getOrElse(0) { "GET" }
        val target = parts.getOrElse(1) { "/" }
        val headers = HashMap<String, String>()
        for (line in lines.drop(1)) {
          val i = line.indexOf(':')
          if (i > 0) headers[line.substring(0, i).trim().lowercase()] = line.substring(i + 1).trim()
        }
        val path = target.substringBefore('?')
        val query = parseQuery(target.substringAfter('?', ""))
        val presented = headers["x-agent-token"] ?: query["t"] ?: query["k"]
        if (!isPrivate(sock.inetAddress) || presented != token) return status(out, 403)
        val ip = sock.inetAddress.hostAddress ?: "?"
        if (!sock.inetAddress.isLoopbackAddress) {
          val c = clientMap.getOrPut(ip) { Client(ip, "Phone", "unknown", 0) }
          c.lastSeen = System.currentTimeMillis()
          if (path == "/hello") {
            query["name"]?.take(40)?.let { c.name = it }
            query["platform"]?.take(12)?.let { c.platform = it }
          }
        }
        when (path) {
          "/hello" -> json(out, stat().put("version", 1).toString())
          "/join", "/browse" -> browse(out, query["path"].orEmpty())
          "/list" -> json(out, list())
          "/file" -> file(out, method, query["rel"], headers["range"], query["dl"] == "1")
          "/stat" -> json(out, stat().toString())
          "/keyframes" -> keyframes(out, query["rel"], query["step"]?.toDoubleOrNull() ?: 6.0)
          "/thumb" -> thumb(out, query["rel"], query["size"]?.toIntOrNull() ?: 480)
          else -> status(out, 404)
        }
        out.flush()
      } catch (e: Exception) {
        // client went away mid-transfer (seek, closed player): nothing to do
      }
    }
  }

  private fun readHead(input: InputStream): String? {
    val buf = StringBuilder()
    var last4 = 0
    while (buf.length < 16 * 1024) {
      val b = input.read()
      if (b < 0) return null
      buf.append(b.toChar())
      last4 = (last4 shl 8) or b
      if (last4 == 0x0D0A0D0A) return buf.substring(0, buf.length - 4)
    }
    return null
  }

  private fun parseQuery(q: String): Map<String, String> =
    q.split('&').filter { it.isNotEmpty() }.associate {
      val k = it.substringBefore('=')
      val v = it.substringAfter('=', "")
      URLDecoder.decode(k, "UTF-8") to URLDecoder.decode(v, "UTF-8")
    }

  private fun isPrivate(a: InetAddress) = a.isSiteLocalAddress || a.isLoopbackAddress || a.isLinkLocalAddress

  private fun status(out: OutputStream, code: Int) {
    out.write("HTTP/1.1 $code ${if (code == 404) "Not Found" else "Forbidden"}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
    out.flush()
  }

  private fun json(out: OutputStream, body: String) {
    val bytes = body.toByteArray()
    out.write("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n".toByteArray())
    out.write(bytes)
  }

  private fun stat(): JSONObject {
    val s = StatFs(root.path)
    val (level, charging) = battery()
    return JSONObject()
      .put("name", hostName)
      .put("platform", "android")
      .put("storage", JSONObject().put("total", s.totalBytes).put("free", s.availableBytes))
      .put("battery", if (level >= 0) JSONObject().put("level", level).put("charging", charging) else JSONObject.NULL)
      .put("clients", clients().size)
  }

  private fun esc(v: String) = v.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")
  private fun enc(v: String) = java.net.URLEncoder.encode(v, "UTF-8").replace("+", "%20")

  /** Simple page for browsers (a phone camera opening the QR, or a PC): folders + downloads. */
  private fun browse(out: OutputStream, rel: String) {
    val dir = if (rel.isEmpty()) root else File(root, rel).canonicalFile
    if (!(dir == root || dir.path.startsWith(root.path + File.separator)) || !dir.isDirectory) return status(out, 404)
    val entries = (dir.listFiles() ?: emptyArray()).filter { !it.name.startsWith(".") && !(dir == root && it.name == "Android") }
      .sortedWith(compareBy<File>({ !it.isDirectory }, { it.name.lowercase() }))
    val t = enc(token)
    val sb = StringBuilder()
    sb.append("<!doctype html><html><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>")
    sb.append("<title>").append(esc(hostName)).append("</title><style>body{margin:0;font:16px system-ui,sans-serif;background:#000;color:#fafafa}")
    sb.append("main{max-width:720px;margin:auto;padding:16px}a{color:#fafafa;text-decoration:none}li{list-style:none;border-bottom:1px solid #262626}")
    sb.append("li a{display:flex;justify-content:space-between;gap:12px;padding:14px 4px}small{color:#a3a3a3}ul{padding:0}")
    sb.append(".tip{background:#161616;border-radius:16px;padding:14px;color:#a3a3a3}</style></head><body><main>")
    sb.append("<h1>").append(esc(hostName)).append("</h1><p class=tip>For photos, video streaming and search, open this code in the Pocket Media app (Client).</p>")
    if (rel.isNotEmpty()) sb.append("<p><a href='/browse?t=").append(t).append("&path=").append(enc(rel.substringBeforeLast('/', ""))).append("'>&larr; Back</a> &nbsp;<small>/").append(esc(rel)).append("</small></p>")
    sb.append("<ul>")
    for (e in entries.take(2000)) {
      val r = if (rel.isEmpty()) e.name else "$rel/${e.name}"
      if (e.isDirectory) sb.append("<li><a href='/browse?t=").append(t).append("&path=").append(enc(r)).append("'><span>").append(esc(e.name)).append("/</span><small>folder</small></a></li>")
      else sb.append("<li><a href='/file?t=").append(t).append("&dl=1&rel=").append(enc(r)).append("'><span>").append(esc(e.name)).append("</span><small>").append(e.length() / 1048576).append(" MB</small></a></li>")
    }
    sb.append("</ul></main></body></html>")
    val bytes = sb.toString().toByteArray()
    out.write("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n".toByteArray())
    out.write(bytes)
  }

  /** Index of the shared storage (app-private Android/ and hidden folders skipped), cached 30 s. */
  @Synchronized
  private fun list(): String {
    val now = System.currentTimeMillis()
    listCache?.let { if (now - listAt < 30_000) return it }
    val arr = JSONArray()
    fun walk(dir: File, rel: String) {
      val entries = dir.listFiles() ?: return
      for (f in entries) {
        if (f.name.startsWith(".") || (rel.isEmpty() && f.name == "Android")) continue
        val r = if (rel.isEmpty()) f.name else "$rel/${f.name}"
        if (f.isDirectory) walk(f, r)
        else if (f.isFile) arr.put(JSONArray().put(r).put(f.length()).put(f.lastModified()))
      }
    }
    walk(root, "")
    return arr.toString().also { listCache = it; listAt = now }
  }

  /** File inside the shared root, or null (no ../, no symlink escape, must be a regular file). */
  private fun resolve(rel: String?): File? {
    if (rel.isNullOrEmpty() || rel.contains('\u0000')) return null
    val f = File(root, rel).canonicalFile
    return if (f.path.startsWith(root.path + File.separator) && f.isFile) f else null
  }

  private val videoExt = setOf("mp4", "m4v", "mov", "mkv", "webm", "3gp", "avi", "ts", "mts", "m2ts", "flv", "wmv", "mpg", "mpeg")
  private val audioExt = setOf("mp3", "m4a", "aac", "flac", "ogg", "opus", "wav", "wma")

  private fun thumb(out: OutputStream, rel: String?, size: Int) {
    val f = resolve(rel) ?: return status(out, 404)
    val px = size.coerceIn(64, 2048)
    val ext = f.extension.lowercase()
    val bmp: Bitmap? = try {
      when {
        ext in audioExt -> MediaMetadataRetriever().let { r ->
          try { r.setDataSource(f.path); r.embeddedPicture?.let { decodeSampled(it, px) } } finally { r.release() }
        }
        ext in videoExt -> if (Build.VERSION.SDK_INT >= 29) ThumbnailUtils.createVideoThumbnail(f, Size(px, px), null)
          else MediaMetadataRetriever().let { r -> try { r.setDataSource(f.path); r.frameAtTime } finally { r.release() } }
        else -> if (Build.VERSION.SDK_INT >= 29) ThumbnailUtils.createImageThumbnail(f, Size(px, px), null)
          else decodeFileSampled(f, px)
      }
    } catch (e: Exception) { null }
    if (bmp == null) return status(out, 404)
    val jpg = ByteArrayOutputStream()
    bmp.compress(Bitmap.CompressFormat.JPEG, if (px > 1000) 85 else 78, jpg)
    bmp.recycle()
    val bytes = jpg.toByteArray()
    out.write("HTTP/1.1 200 OK\r\nContent-Type: image/jpeg\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n".toByteArray())
    out.write(bytes)
  }

  private fun sampleFor(w: Int, h: Int, px: Int): Int {
    var n = 1
    while (w / (n * 2) >= px && h / (n * 2) >= px) n *= 2
    return n
  }

  private fun decodeSampled(data: ByteArray, px: Int): Bitmap? {
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(data, 0, data.size, o)
    return BitmapFactory.decodeByteArray(data, 0, data.size, BitmapFactory.Options().apply { inSampleSize = sampleFor(o.outWidth, o.outHeight, px) })
  }

  private fun decodeFileSampled(f: File, px: Int): Bitmap? {
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(f.path, o)
    return BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inSampleSize = sampleFor(o.outWidth, o.outHeight, px) })
  }

  private fun keyframes(out: OutputStream, rel: String?, step: Double) {
    val f = resolve(rel) ?: return status(out, 404)
    val ex = MediaExtractor()
    try {
      ex.setDataSource(f.path)
      val track = (0 until ex.trackCount).firstOrNull { ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true }
        ?: return status(out, 404)
      ex.selectTrack(track)
      val format = ex.getTrackFormat(track)
      val durationUs = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else 0L
      if (durationUs <= 0) return status(out, 404)
      val stepUs = (step.coerceIn(1.0, 60.0) * 1_000_000).toLong()
      val times = java.util.TreeSet<Long>()
      var t = 0L
      while (t < durationUs) {
        ex.seekTo(t, MediaExtractor.SEEK_TO_NEXT_SYNC)
        val sample = ex.sampleTime
        if (sample < 0) break
        times.add(sample)
        t = maxOf(t + stepUs, sample + 1)
      }
      if (times.isEmpty()) return status(out, 404)
      json(out, JSONArray(times.map { it / 1_000_000.0 }).toString())
    } catch (e: Exception) {
      status(out, 404) // container not supported by MediaExtractor: the server falls back to its own scan
    } finally {
      ex.release()
    }
  }

  private fun file(out: OutputStream, method: String, rel: String?, range: String?, download: Boolean = false) {
    val f = resolve(rel) ?: return status(out, 404)
    val size = f.length()
    var start = 0L
    var end = size - 1
    var partial = false
    val m = range?.let { Regex("^bytes=(\\d*)-(\\d*)$").find(it.trim()) }
    if (m != null) {
      val (a, b) = m.destructured
      if (a.isEmpty()) start = maxOf(0, size - (b.toLongOrNull() ?: 0))
      else { start = a.toLong(); if (b.isNotEmpty()) end = minOf(b.toLong(), size - 1) }
      if (start > end || start >= size) {
        out.write("HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */$size\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
        return
      }
      partial = true
    }
    val ext = f.extension.lowercase()
    val type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: if (ext == "mkv") "video/x-matroska" else "application/octet-stream"
    val len = end - start + 1
    val sb = StringBuilder()
    sb.append(if (partial) "HTTP/1.1 206 Partial Content\r\n" else "HTTP/1.1 200 OK\r\n")
    sb.append("Content-Type: $type\r\nContent-Length: $len\r\nAccept-Ranges: bytes\r\nConnection: close\r\n")
    if (download) sb.append("Content-Disposition: attachment; filename*=UTF-8''${enc(f.name)}\r\n")
    if (partial) sb.append("Content-Range: bytes $start-$end/$size\r\n")
    sb.append("\r\n")
    out.write(sb.toString().toByteArray())
    if (method == "HEAD") return
    RandomAccessFile(f, "r").use { raf ->
      raf.seek(start)
      val buf = ByteArray(64 * 1024)
      var left = len
      while (left > 0) {
        val n = raf.read(buf, 0, minOf(buf.size.toLong(), left).toInt())
        if (n < 0) break
        out.write(buf, 0, n)
        left -= n
      }
    }
  }
}
