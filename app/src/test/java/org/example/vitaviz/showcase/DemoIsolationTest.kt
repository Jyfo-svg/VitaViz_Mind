package org.example.vitaviz.showcase

import java.io.File
import org.junit.Assert.*
import org.junit.Test

class DemoIsolationTest {
    @Test fun demoOnlyServesLocalAssetsAndBlocksAllExternalHosts() {
        assertTrue(isTrustedDemoSiteUrl(DEMO_HOME))
        assertFalse(isTrustedDemoSiteUrl("https://example.invalid/site/index.html"))
        assertTrue(isAllowedDemoAssetRequest(DEMO_HOME, "GET"))
        assertTrue(isAllowedDemoAssetRequest("https://appassets.androidplatform.net/site/assets/index-abc123.js", "GET"))
        assertTrue(isAllowedDemoAssetRequest("https://appassets.androidplatform.net/site/assets/index-abc123.css", "GET"))
        assertFalse(isAllowedDemoAssetRequest(DEMO_HOME, "POST"))
        assertFalse(isAllowedDemoAssetRequest("https://example.invalid/vitaviz/api/authority/dashboard", "GET"))
        assertFalse(isAllowedDemoAssetRequest("https://example.invalid/api/health-connect/v1/records", "POST"))
        assertFalse(isAllowedDemoAssetRequest("https://appassets.androidplatform.net/site/assets/../secret.json", "GET"))
        assertTrue(DEMO_STRICT_CSP.contains("connect-src 'none'"))
    }

    @Test fun offlineManifest() {
        val text = File("src/main/AndroidManifest.xml").readText()
        for (permission in listOf("INTERNET", "REQUEST_INSTALL_PACKAGES", "permission.health", "OtaFileProvider")) assertFalse(text.contains(permission))
    }

    @Test fun noFeedbackPersistenceOrDeviceDiagnostics() {
        assertFalse(isAllowedDemoNamespace("feedback"))
        assertFalse(isAllowedDemoNamespace("ai_history"))
        assertTrue(isAllowedDemoNamespace("reports"))
        val src = File("src/main/java/org/example/vitaviz/showcase/MainActivity.kt").readText()
        for (term in listOf("exportFeedback", "getDemoDiagnostics", "Build.MODEL", "ACTION_SEND"))
            assertFalse(src.contains(term))
    }
}
