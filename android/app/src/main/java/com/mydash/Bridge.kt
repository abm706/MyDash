package com.mydash

import android.Manifest
import android.app.ActivityOptions
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * كل دالة هنا تقدر تستدعيها من الواجهة هكذا:   Android.launchApp("com.google.android.apps.maps")
 * تبي تضيف ميزة جديدة تحتاج الجهاز؟ أضف دالة هنا عليها @JavascriptInterface وابنِ التطبيق مرة.
 */
class Bridge(private val a: MainActivity) {

    private val pm: PackageManager get() = a.packageManager
    private val iconCache = HashMap<String, String>()

    // ================= معلومات =================

    @JavascriptInterface
    fun getInfo(): String = JSONObject().apply {
        put("app", "MyDash")
        put("version", "1.0")
        put("android", Build.VERSION.RELEASE)
        put("sdk", Build.VERSION.SDK_INT)
        put("device", Build.MANUFACTURER + " " + Build.MODEL)
        put("source", a.prefs.getString("source", "assets"))
        put("url", a.prefs.getString("url", ""))
        put("folder", MainActivity.UI_FOLDER.absolutePath)
        put("folderExists", File(MainActivity.UI_FOLDER, "index.html").exists())
        put("storage", hasStorage())
        put("location", a.hasLocationPermission())
        put("multiWindow", Build.VERSION.SDK_INT >= 24 && a.isInMultiWindowMode)
        put("isDefaultHome", isDefaultHome())
    }.toString()

    @JavascriptInterface
    fun getLastLocation(): String = a.lastLocation?.let { a.locationJson(it) } ?: ""

    // ================= التطبيقات =================

    /** قائمة كل التطبيقات اللي لها أيقونة: [{name, pkg}] */
    @JavascriptInterface
    fun getApps(): String {
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val list = pm.queryIntentActivities(intent, 0)
            .filter { it.activityInfo.packageName != a.packageName }
            .map { it.loadLabel(pm).toString() to it.activityInfo.packageName }
            .distinctBy { it.second }
            .sortedBy { it.first.lowercase() }
        val arr = JSONArray()
        for ((name, pkg) in list) arr.put(JSONObject().put("name", name).put("pkg", pkg))
        return arr.toString()
    }

    /** أيقونة التطبيق كصورة (data:image/png;base64,...) */
    @JavascriptInterface
    fun getAppIcon(pkg: String): String {
        iconCache[pkg]?.let { return it }
        return try {
            val d = pm.getApplicationIcon(pkg)
            val size = 128
            val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val c = Canvas(bmp)
            d.setBounds(0, 0, size, size)
            d.draw(c)
            val out = ByteArrayOutputStream()
            bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
            val s = "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            iconCache[pkg] = s
            s
        } catch (e: Exception) { "" }
    }

    private fun launchIntent(pkg: String): Intent? =
        pm.getLaunchIntentForPackage(pkg)?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    /** فتح تطبيق بملء الشاشة */
    @JavascriptInterface
    fun launchApp(pkg: String): Boolean {
        val i = launchIntent(pkg) ?: return false
        a.runOnUiThread { try { a.startActivity(i) } catch (ignored: Exception) {} }
        return true
    }

    /**
     * فتح تطبيق داخل مساحة محددة من الشاشة (مكان المربع).
     * x,y,w,h بوحدات CSS من الواجهة.
     * - إذا الشاشة تدعم النوافذ العائمة (freeform) يفتح بالضبط في المكان
     * - إذا الواجهة حالياً في وضع تقسيم الشاشة يفتح في النص الثاني
     * - غير كذا يفتح بملء الشاشة
     */
    @JavascriptInterface
    fun launchAppInArea(pkg: String, x: Float, y: Float, w: Float, h: Float): Boolean {
        val i = launchIntent(pkg) ?: return false
        a.runOnUiThread {
            try {
                if (Build.VERSION.SDK_INT >= 24) {
                    if (a.isInMultiWindowMode) i.addFlags(Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT)
                    val d = a.resources.displayMetrics.density
                    val loc = IntArray(2)
                    a.web.getLocationOnScreen(loc)
                    val r = Rect(
                        loc[0] + (x * d).toInt(), loc[1] + (y * d).toInt(),
                        loc[0] + ((x + w) * d).toInt(), loc[1] + ((y + h) * d).toInt())
                    val opts = ActivityOptions.makeBasic().setLaunchBounds(r)
                    a.startActivity(i, opts.toBundle())
                } else {
                    a.startActivity(i)
                }
            } catch (ignored: Exception) {
                try { launchIntent(pkg)?.let { a.startActivity(it) } } catch (ignored2: Exception) {}
            }
        }
        return true
    }

    /** فتح تطبيق في النص الثاني من الشاشة (يشتغل لو الواجهة في وضع تقسيم الشاشة) */
    @JavascriptInterface
    fun launchAdjacent(pkg: String): Boolean {
        val i = launchIntent(pkg) ?: return false
        if (Build.VERSION.SDK_INT >= 24)
            i.addFlags(Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT or Intent.FLAG_ACTIVITY_MULTIPLE_TASK)
        a.runOnUiThread { try { a.startActivity(i) } catch (ignored: Exception) {} }
        return true
    }

    /** فتح رابط (مثلاً geo: أو google.navigation:) في التطبيق المناسب */
    @JavascriptInterface
    fun openUri(uri: String, pkg: String?): Boolean {
        val i = Intent(Intent.ACTION_VIEW, Uri.parse(uri)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (!pkg.isNullOrBlank()) i.setPackage(pkg)
        a.runOnUiThread { try { a.startActivity(i) } catch (ignored: Exception) {} }
        return true
    }

    // ================= المربع (صفحة ويب فوق الواجهة) =================

    @JavascriptInterface
    fun showWebPanel(url: String, x: Float, y: Float, w: Float, h: Float, desktop: Boolean) {
        a.runOnUiThread { a.showPanel(url, x, y, w, h, desktop) }
    }

    @JavascriptInterface
    fun hideWebPanel() { a.runOnUiThread { a.hidePanel() } }

    @JavascriptInterface
    fun webPanelBack() { a.runOnUiThread { if (a.panelWeb.canGoBack()) a.panelWeb.goBack() } }

    @JavascriptInterface
    fun webPanelReload() { a.runOnUiThread { a.panelWeb.reload() } }

    @JavascriptInterface
    fun webPanelHome() {
        a.runOnUiThread { (a.panelWeb.tag as? String)?.let { a.panelWeb.loadUrl(it) } }
    }

    // ================= مصدر الواجهة =================

    /** source: "assets" | "folder" | "url" */
    @JavascriptInterface
    fun setUiSource(source: String, url: String) {
        a.prefs.edit().putString("source", source).putString("url", url).apply()
    }

    @JavascriptInterface
    fun reload() { a.runOnUiThread { a.loadUi() } }

    /** يرجع للواجهة الأصلية اللي داخل التطبيق (لو خربت ملفاتك) */
    @JavascriptInterface
    fun resetToBuiltIn() {
        a.prefs.edit().putString("source", "assets").apply()
        a.runOnUiThread { a.loadBuiltInUi() }
    }

    /** ينسخ ملفات الواجهة الأصلية إلى /sdcard/MyDash/ui عشان تعدّل عليها */
    @JavascriptInterface
    fun exportUiToFolder(overwrite: Boolean): String {
        if (!hasStorage()) return "no-permission"
        return try {
            copyAssetDir("ui", MainActivity.UI_FOLDER, overwrite)
            "ok"
        } catch (e: Exception) { "error: " + e.message }
    }

    private fun copyAssetDir(path: String, dest: File, overwrite: Boolean) {
        val children = a.assets.list(path) ?: return
        if (children.isEmpty()) {
            if (dest.exists() && !overwrite) return
            dest.parentFile?.mkdirs()
            a.assets.open(path).use { input -> dest.outputStream().use { input.copyTo(it) } }
            return
        }
        dest.mkdirs()
        for (c in children) copyAssetDir("$path/$c", File(dest, c), overwrite)
    }

    // ================= صلاحيات وإعدادات النظام =================

    fun hasStorage(): Boolean =
        if (Build.VERSION.SDK_INT >= 30) Environment.isExternalStorageManager()
        else a.checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED

    @JavascriptInterface
    fun requestStorage() {
        a.runOnUiThread {
            if (Build.VERSION.SDK_INT >= 30) {
                try {
                    a.startActivity(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                        Uri.parse("package:" + a.packageName)))
                } catch (ignored: Exception) {
                    a.startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
                }
            } else {
                a.requestPermissions(arrayOf(
                    Manifest.permission.READ_EXTERNAL_STORAGE,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE), MainActivity.REQ_STORAGE)
            }
        }
    }

    @JavascriptInterface
    fun requestLocation() { a.runOnUiThread { a.ensureLocationPermission() } }

    @JavascriptInterface
    fun openLocationSettings() = openSettings(Settings.ACTION_LOCATION_SOURCE_SETTINGS)

    @JavascriptInterface
    fun openHomeSettings() = openSettings(Settings.ACTION_HOME_SETTINGS)

    @JavascriptInterface
    fun openSystemSettings() = openSettings(Settings.ACTION_SETTINGS)

    @JavascriptInterface
    fun openAppInfo(pkg: String) {
        a.runOnUiThread {
            try {
                a.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (ignored: Exception) {}
        }
    }

    private fun openSettings(action: String) {
        a.runOnUiThread {
            try { a.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            catch (ignored: Exception) { a.startActivity(Intent(Settings.ACTION_SETTINGS)) }
        }
    }

    @JavascriptInterface
    fun setImmersive(on: Boolean) {
        a.prefs.edit().putBoolean("immersive", on).apply()
        a.runOnUiThread { a.applyImmersive() }
    }

    private fun isDefaultHome(): Boolean {
        val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val r = pm.resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY)
        return r?.activityInfo?.packageName == a.packageName
    }

    // ================= حفظ بيانات بسيطة (تبقى حتى لو غيرت مصدر الواجهة) =================

    @JavascriptInterface
    fun storeGet(key: String): String = a.prefs.getString("store.$key", "") ?: ""

    @JavascriptInterface
    fun storeSet(key: String, value: String) {
        a.prefs.edit().putString("store.$key", value).apply()
    }
}
