package org.example.vitaviz.showcase

import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsAnimationCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.ByteArrayInputStream
import kotlin.math.abs
import kotlin.math.max
import org.json.JSONObject

internal const val DEMO_HOST = "appassets.androidplatform.net"
internal const val DEMO_HOME = "https://appassets.androidplatform.net/site/index.html"
internal val DEMO_ASSET_REGEX = Regex(
    "^https://appassets[.]androidplatform[.]net/site/assets/[a-zA-Z0-9_-]+[.](js|css|jpg|png|svg)$",
)

internal fun isTrustedDemoSiteUrl(url: String?): Boolean = url == DEMO_HOME

internal fun isAllowedDemoAssetRequest(url: String, method: String): Boolean {
    if (method != "GET") return false
    return url == DEMO_HOME || DEMO_ASSET_REGEX.matches(url)
}

internal const val DEMO_STRICT_CSP =
    "default-src 'none'; " +
        "script-src https://appassets.androidplatform.net/site/assets/; " +
        "style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: blob:; " +
        "connect-src 'none'; " +
        "base-uri 'none'; " +
        "form-action 'none'; " +
        "frame-ancestors 'none'"

// Only trusted local pages can access this bridge.
class VitaVizNativeBridge internal constructor(
    private val host: MainActivity,
) {
    @JavascriptInterface
    fun animationsEnabled(): Boolean = android.animation.ValueAnimator.areAnimatorsEnabled()

    @JavascriptInterface
    fun haptic(kind: String) {
        host.handleNativeHaptic(kind)
    }

    @JavascriptInterface
    fun getImeState(): String = host.handleGetImeState()

    @JavascriptInterface
    fun demoDbRead(namespace: String): String = host.handleDemoDbRead(namespace)

    @JavascriptInterface
    fun demoDbWrite(namespace: String, payload: String): Boolean =
        host.handleDemoDbWrite(namespace, payload)

    @JavascriptInterface
    fun demoDbReset(): Boolean = host.handleDemoDbReset()

    @JavascriptInterface
    fun setAppearance(mode: String) = host.chooseAppearance(mode)

    @JavascriptInterface
    fun systemDark(): Boolean = (host.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    @JavascriptInterface
    fun setModalOverlay(active: Boolean) {
        host.handleSetModalOverlay(active)
    }

}

class MainActivity : ComponentActivity() {
    private lateinit var page: WebView
    private lateinit var container: android.widget.FrameLayout
    private lateinit var nativeHaptics: NativeHaptics
    private lateinit var demoDb: DemoLocalDb
    private val hapticThrottle = NativeHapticThrottle()
    @Volatile private var trustedPageUrl: String? = null
    private var pageReady = false
    private var lastImeVisible = false
    private var lastImeHeightCss = 0f
    private var lastImeAnimating = false
    private var imeTargetVisible = false
    private var lastSafeTopCss = -1f
    private var lastSafeBottomCss = -1f
    private var modalOverlayActive = false

    internal fun chooseAppearance(mode: String) {
        runOnUiThread {
            if (!::page.isInitialized || !isTrustedDemoSiteUrl(page.url) || mode !in setOf("dark", "light", "system")) return@runOnUiThread
            getSharedPreferences("appearance", MODE_PRIVATE).edit().putString("mode", mode).apply()
            applySystemBarAppearance()
        }
    }

    private fun applySystemBarAppearance(config: Configuration = resources.configuration) {
        val isDark = darkAppearance(config)
        val bg = if (isDark) Color.parseColor("#131A1E") else Color.parseColor("#F1F5F7")
        window.decorView.setBackgroundColor(bg)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.TRANSPARENT
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.TRANSPARENT
        if (::container.isInitialized) container.setBackgroundColor(bg)
        if (::page.isInitialized) page.setBackgroundColor(bg)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = !isDark && !modalOverlayActive
        controller.isAppearanceLightNavigationBars = !isDark
    }

    internal fun handleSetModalOverlay(active: Boolean) {
        if (!isTrustedNow()) return
        runOnUiThread {
            if (!::page.isInitialized || !isTrustedDemoSiteUrl(page.url)) return@runOnUiThread
            if (modalOverlayActive == active) return@runOnUiThread
            modalOverlayActive = active
            val isDark = darkAppearance()
            val controller = WindowInsetsControllerCompat(window, window.decorView)
            controller.isAppearanceLightStatusBars = !isDark && !modalOverlayActive
            controller.isAppearanceLightNavigationBars = !isDark
        }
    }

    private fun dispatchSafeInsetsToWeb(topCss: Float, bottomCss: Float, force: Boolean = false) {
        val changed = force ||
            abs(topCss - lastSafeTopCss) >= 0.5f ||
            abs(bottomCss - lastSafeBottomCss) >= 0.5f
        lastSafeTopCss = topCss
        lastSafeBottomCss = bottomCss
        if (!changed || !pageReady || !::page.isInitialized) return
        val payload = JSONObject()
            .put("top", topCss.toDouble())
            .put("bottom", bottomCss.toDouble())
            .toString()
        val js = "window.__vvNativeInsets && window.__vvNativeInsets($payload);"
        page.post {
            if (isTrustedDemoSiteUrl(page.url)) {
                page.evaluateJavascript(js, null)
            }
        }
    }

    private fun dispatchImeToWeb(visible: Boolean, heightCss: Float, animating: Boolean, force: Boolean = false) {
        val changed = force ||
            visible != lastImeVisible ||
            animating != lastImeAnimating ||
            abs(heightCss - lastImeHeightCss) >= 0.5f
        lastImeVisible = visible
        lastImeHeightCss = heightCss
        lastImeAnimating = animating
        if (!changed || !pageReady || !::page.isInitialized) return
        val payload = JSONObject()
            .put("visible", visible)
            .put("height", heightCss.toDouble())
            .put("animating", animating)
            .toString()
        val js = "window.__vvNativeIme && window.__vvNativeIme($payload);"
        page.post {
            if (isTrustedDemoSiteUrl(page.url)) {
                page.evaluateJavascript(js, null)
            }
        }
    }

    private fun applyStaticSystemInsets(insets: WindowInsetsCompat) {
        val sys = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
        if (container.paddingLeft != sys.left ||
            container.paddingTop != 0 ||
            container.paddingRight != sys.right ||
            container.paddingBottom != 0
        ) {
            container.setPadding(sys.left, 0, sys.right, 0)
        }
        val density = resources.displayMetrics.density.coerceAtLeast(1f)
        dispatchSafeInsetsToWeb(sys.top / density, sys.bottom / density)
    }

    private fun computeImeLiftCss(insets: WindowInsetsCompat): Float {
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        val density = resources.displayMetrics.density.coerceAtLeast(1f)
        return max(0, ime.bottom) / density
    }

    private fun isTrustedNow(): Boolean = isTrustedDemoSiteUrl(trustedPageUrl)

    internal fun handleNativeHaptic(kind: String) {
        if (!isTrustedNow()) return
        runOnUiThread {
            if (!::page.isInitialized || !isTrustedDemoSiteUrl(page.url)) return@runOnUiThread
            if (!hapticThrottle.allow(kind)) return@runOnUiThread
            nativeHaptics.perform(kind, container)
        }
    }

    internal fun handleGetImeState(): String =
        JSONObject()
            .put("visible", lastImeVisible)
            .put("height", lastImeHeightCss.toDouble())
            .put("animating", lastImeAnimating)
            .toString()

    internal fun handleDemoDbRead(namespace: String): String {
        if (!isTrustedNow()) return ""
        return demoDb.readNamespace(namespace)
    }

    internal fun handleDemoDbWrite(namespace: String, payload: String): Boolean {
        if (!isTrustedNow()) return false
        return demoDb.writeNamespace(namespace, payload)
    }

    internal fun handleDemoDbReset(): Boolean {
        if (!isTrustedNow()) return false
        return demoDb.resetAll()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Screenshots and screen recordings remain enabled for Demo testers.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        nativeHaptics = NativeHaptics(this)
        demoDb = DemoLocalDb(applicationContext)

        container = android.widget.FrameLayout(this)

        ViewCompat.setOnApplyWindowInsetsListener(container) { _, insets ->
            applyStaticSystemInsets(insets)
            val imeVisible = insets.isVisible(WindowInsetsCompat.Type.ime())
            val liftCss = computeImeLiftCss(insets)
            imeTargetVisible = imeVisible
            if (!lastImeAnimating) {
                dispatchImeToWeb(imeVisible || liftCss > 0.5f, liftCss, animating = false)
            }
            WindowInsetsCompat.CONSUMED
        }

        ViewCompat.setWindowInsetsAnimationCallback(
            container,
            object : WindowInsetsAnimationCompat.Callback(DISPATCH_MODE_STOP) {
                override fun onPrepare(animation: WindowInsetsAnimationCompat) {
                    // onApplyWindowInsets receives the end state before the first IME frame.
                    if ((animation.typeMask and WindowInsetsCompat.Type.ime()) != 0) {
                        lastImeAnimating = true
                    }
                }

                override fun onStart(
                    animation: WindowInsetsAnimationCompat,
                    bounds: WindowInsetsAnimationCompat.BoundsCompat,
                ): WindowInsetsAnimationCompat.BoundsCompat {
                    if ((animation.typeMask and WindowInsetsCompat.Type.ime()) != 0) {
                        val rootInsets = ViewCompat.getRootWindowInsets(container)
                        imeTargetVisible = rootInsets?.isVisible(WindowInsetsCompat.Type.ime()) == true
                        if (imeTargetVisible) {
                            dispatchImeToWeb(true, lastImeHeightCss, animating = true, force = true)
                        } else {
                            dispatchImeToWeb(lastImeHeightCss > 0.5f, lastImeHeightCss, animating = true)
                        }
                    }
                    return bounds
                }

                override fun onProgress(
                    insets: WindowInsetsCompat,
                    runningAnimations: MutableList<WindowInsetsAnimationCompat>,
                ): WindowInsetsCompat {
                    val hasImeAnim = runningAnimations.any {
                        (it.typeMask and WindowInsetsCompat.Type.ime()) != 0
                    }
                    if (hasImeAnim) {
                        val liftCss = computeImeLiftCss(insets)
                        val visible = imeTargetVisible || liftCss > 0.5f
                        dispatchImeToWeb(visible, liftCss, animating = true)
                    }
                    return insets
                }

                override fun onEnd(animation: WindowInsetsAnimationCompat) {
                    if ((animation.typeMask and WindowInsetsCompat.Type.ime()) != 0) {
                        val rootInsets = ViewCompat.getRootWindowInsets(container)
                        val imeVisible = rootInsets?.isVisible(WindowInsetsCompat.Type.ime()) == true
                        val liftCss = if (rootInsets != null) computeImeLiftCss(rootInsets) else 0f
                        imeTargetVisible = imeVisible
                        dispatchImeToWeb(
                            imeVisible && liftCss > 0.5f,
                            if (imeVisible) liftCss else 0f,
                            animating = false,
                            force = true,
                        )
                    }
                }
            },
        )

        WebView.setWebContentsDebuggingEnabled(false)
        page = WebView(this)
        page.isHapticFeedbackEnabled = true
        container.addView(page)
        setContentView(container)
        applySystemBarAppearance()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (ViewCompat.getRootWindowInsets(container)?.isVisible(WindowInsetsCompat.Type.ime()) == true) {
                    WindowInsetsControllerCompat(window, page).hide(WindowInsetsCompat.Type.ime())
                    return
                }
                if (page.canGoBack()) {
                    page.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    isEnabled = true
                }
            }
        })

        with(page.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_NO_CACHE
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            setGeolocationEnabled(false)
        }
        CookieManager.getInstance().setAcceptCookie(false)
        page.addJavascriptInterface(VitaVizNativeBridge(this), "VitaVizNative")

        page.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                trustedPageUrl = url
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                trustedPageUrl = url
                if (isTrustedDemoSiteUrl(url)) {
                    pageReady = true
                    if (lastSafeTopCss >= 0f && lastSafeBottomCss >= 0f) {
                        dispatchSafeInsetsToWeb(lastSafeTopCss, lastSafeBottomCss, force = true)
                    }
                    dispatchImeToWeb(lastImeVisible, lastImeHeightCss, lastImeAnimating, force = true)
                }
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                // Gracefully recreate activity instead of crashing out to home screen if OS kills renderer.
                trustedPageUrl = null
                pageReady = false
                if (!isFinishing && !isDestroyed) {
                    recreate()
                }
                return true
            }

            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                // Demo never navigates out of the offline app shell or opens external links.
                return true
            }

            override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest): WebResourceResponse {
                val url = req.url.toString()
                val blocked = WebResourceResponse(
                    "text/plain",
                    "utf-8",
                    403,
                    "Forbidden",
                    emptyMap(),
                    ByteArrayInputStream(byteArrayOf()),
                )
                if (!isAllowedDemoAssetRequest(url, req.method)) return blocked
                val path = req.url.path?.drop(1) ?: return blocked
                val type = when (path.substringAfterLast('.')) {
                    "html" -> "text/html"
                    "css" -> "text/css"
                    "js" -> "application/javascript"
                    "svg" -> "image/svg+xml"
                    "png" -> "image/png"
                    else -> "image/jpeg"
                }
                val stream = try {
                    assets.open(path)
                } catch (_: Exception) {
                    return blocked
                }
                val encoding = if (type == "image/jpeg" || type == "image/png") null else "utf-8"
                return WebResourceResponse(
                    type,
                    encoding,
                    200,
                    "OK",
                    mapOf(
                        "Cache-Control" to "no-store",
                        "Content-Security-Policy" to DEMO_STRICT_CSP,
                        "X-Content-Type-Options" to "nosniff",
                    ),
                    stream,
                )
            }
        }
        trustedPageUrl = DEMO_HOME
        page.loadUrl(DEMO_HOME)
    }

    override fun onResume() {
        super.onResume()
        applySystemBarAppearance()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        applySystemBarAppearance(newConfig)
        if (::page.isInitialized && isTrustedDemoSiteUrl(page.url)) page.evaluateJavascript("window.dispatchEvent(new Event('vv-system-theme'))",null)
    }

    override fun onDestroy() {
        demoDb.close()
        (page.parent as? ViewGroup)?.removeView(page)
        page.destroy()
        super.onDestroy()
    }
}
