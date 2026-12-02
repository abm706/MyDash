package com.mydash

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.view.View
import android.view.WindowManager
import android.webkit.GeolocationPermissions
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject
import java.io.File

/**
 * التطبيق نفسه "غلاف" بسيط:
 *  - يعرض الواجهة (ملفات HTML) في WebView يملأ الشاشة
 *  - يعطي الواجهة أدوات من الجهاز عن طريق كائن اسمه Android (شوف Bridge.kt)
 *  - فيه WebView ثاني صغير يطلع فوق "مربع الخريطة" لعرض أي موقع (قوقل ماب، يوتيوب...)
 *
 * الواجهة نفسها ما تحتاج إعادة بناء التطبيق: تتعدل من الملفات.
 */
class MainActivity : Activity(), LocationListener {

    lateinit var web: WebView
    lateinit var panelWeb: WebView
    private lateinit var root: FrameLayout
    lateinit var prefs: SharedPreferences

    private var locationManager: LocationManager? = null
    var lastLocation: Location? = null
    private var prevGps: Location? = null

    companion object {
        const val REQ_LOCATION = 10
        const val REQ_STORAGE = 11
        const val ASSET_UI = "file:///android_asset/ui/index.html"
        val UI_FOLDER: File get() = File(Environment.getExternalStorageDirectory(), "MyDash/ui")
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = getSharedPreferences("mydash", Context.MODE_PRIVATE)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WebView.setWebContentsDebuggingEnabled(true)

        root = FrameLayout(this)

        web = WebView(this)
        setupWebView(web, isPanel = false)
        web.addJavascriptInterface(Bridge(this), "Android")

        panelWeb = WebView(this)
        setupWebView(panelWeb, isPanel = true)
        panelWeb.visibility = View.GONE

        root.addView(web, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        root.addView(panelWeb, FrameLayout.LayoutParams(1, 1))
        setContentView(root)

        hideSystemBars()
        loadUi()
        ensureLocationPermission()
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Suppress("DEPRECATION")
    private fun setupWebView(v: WebView, isPanel: Boolean) {
        v.setBackgroundColor(0xFF05070A.toInt())
        with(v.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setGeolocationEnabled(true)
            loadWithOverviewMode = true
            useWideViewPort = true
            if (!isPanel) {
                allowFileAccess = true
                allowFileAccessFromFileURLs = true
                allowUniversalAccessFromFileURLs = true
            }
        }
        v.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?, callback: GeolocationPermissions.Callback?
            ) {
                callback?.invoke(origin, true, false)
            }
        }
        v.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val scheme = request?.url?.scheme ?: return false
                // روابط http/https تفتح داخل نفس المربع، والباقي (intent:// وغيره) نتجاهله
                return !(scheme == "http" || scheme == "https" || scheme == "file")
            }
        }
    }

    /** وين نقرأ الواجهة: من داخل التطبيق، أو من مجلد على الجهاز، أو من رابط */
    fun uiUrl(): String {
        when (prefs.getString("source", "assets")) {
            "folder" -> {
                val f = File(UI_FOLDER, "index.html")
                if (f.exists() && f.canRead()) return "file://" + f.absolutePath
            }
            "url" -> {
                val u = prefs.getString("url", "") ?: ""
                if (u.isNotBlank()) return u
            }
        }
        return ASSET_UI
    }

    fun loadUi() {
        hidePanel()
        web.clearCache(true)
        web.loadUrl(uiUrl())
    }

    fun loadBuiltInUi() {
        hidePanel()
        web.loadUrl(ASSET_UI)
    }

    // ---------- المربع (WebView صغير فوق الواجهة) ----------

    fun showPanel(url: String, x: Float, y: Float, w: Float, h: Float, desktop: Boolean) {
        val d = resources.displayMetrics.density
        val lp = FrameLayout.LayoutParams((w * d).toInt().coerceAtLeast(1), (h * d).toInt().coerceAtLeast(1))
        lp.leftMargin = (x * d).toInt()
        lp.topMargin = (y * d).toInt()
        panelWeb.layoutParams = lp

        val s = panelWeb.settings
        val ua = WebViewDefaultUa.get(this)
        s.userAgentString = if (desktop)
            ua.replace("; wv", "").replace(" Mobile", "").replace(Regex("\\(Linux; Android [^)]*\\)"), "(X11; Linux x86_64)")
        else ua

        if (panelWeb.tag != url) {
            panelWeb.tag = url
            panelWeb.loadUrl(url)
        }
        panelWeb.visibility = View.VISIBLE
        panelWeb.onResume()
    }

    fun hidePanel() {
        if (panelWeb.visibility != View.GONE) {
            panelWeb.visibility = View.GONE
            panelWeb.onPause()
        }
    }

    // ---------- رجوع ----------

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (panelWeb.visibility == View.VISIBLE && panelWeb.canGoBack()) {
            panelWeb.goBack(); return
        }
        // كواجهة رئيسية ما نطلع؛ نخبر الواجهة تسكّر أي نافذة مفتوحة
        js("window.onAndroidBack && window.onAndroidBack()")
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        startLocation()
        js("window.onAndroidResume && window.onAndroidResume()")
    }

    override fun onPause() {
        super.onPause()
        stopLocation()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    @Suppress("DEPRECATION")
    private fun hideSystemBars() {
        if (prefs.getBoolean("immersive", true)) {
            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)
        } else {
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE
        }
    }

    fun applyImmersive() = hideSystemBars()

    /** تشغيل كود جافاسكربت داخل الواجهة */
    fun js(code: String) {
        runOnUiThread { if (::web.isInitialized) web.evaluateJavascript(code, null) }
    }

    // ---------- الموقع والسرعة ----------

    fun hasLocationPermission(): Boolean =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    fun ensureLocationPermission() {
        if (!hasLocationPermission()) {
            requestPermissions(arrayOf(
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION), REQ_LOCATION)
        }
    }

    @SuppressLint("MissingPermission")
    private fun startLocation() {
        if (!hasLocationPermission()) return
        val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        locationManager = lm
        try {
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER))
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 500L, 0f, this)
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER))
                lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 30_000L, 50f, this)
            val last = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)
                ?: lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
            if (last != null) onLocationChanged(last)
        } catch (e: Exception) {
            // بعض الشاشات ما فيها مزوّد شبكة، عادي
        }
    }

    private fun stopLocation() {
        try { locationManager?.removeUpdates(this) } catch (ignored: Exception) {}
    }

    override fun onLocationChanged(location: Location) {
        lastLocation = location
        var speedKmh = -1.0
        if (location.provider == LocationManager.GPS_PROVIDER) {
            speedKmh = if (location.hasSpeed()) location.speed * 3.6 else {
                val p = prevGps
                if (p != null && location.time > p.time)
                    location.distanceTo(p) / ((location.time - p.time) / 1000.0) * 3.6
                else 0.0
            }
            prevGps = location
        }
        js("window.onLocation && window.onLocation(" + locationJson(location, speedKmh) + ")")
    }

    fun locationJson(l: Location, speedKmh: Double = -1.0): String = JSONObject().apply {
        put("lat", l.latitude)
        put("lon", l.longitude)
        put("accuracy", l.accuracy.toDouble())
        put("provider", l.provider ?: "")
        put("speed", speedKmh)
        put("time", l.time)
    }.toString()

    @Deprecated("Deprecated in Java")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
    override fun onProviderEnabled(provider: String) { startLocation() }
    override fun onProviderDisabled(provider: String) {}

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_LOCATION) startLocation()
        js("window.onAndroidResume && window.onAndroidResume()")
    }
}

/** نحفظ الـ User-Agent الأصلي عشان نقدر نرجع له بعد وضع "سطح المكتب" */
object WebViewDefaultUa {
    private var ua: String? = null
    fun get(ctx: Context): String {
        if (ua == null) ua = android.webkit.WebSettings.getDefaultUserAgent(ctx)
        return ua!!
    }
}
