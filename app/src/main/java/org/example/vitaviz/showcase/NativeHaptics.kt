package org.example.vitaviz.showcase

import android.content.Context
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.util.Log
import android.view.HapticFeedbackConstants
import android.view.View

/**
 * Hardware-backed native haptic feedback dispatcher for Android 9–16 (incl. ColorOS / OPPO Find X9).
 *
 * Three distinct tactile profiles:
 * - "slider": Crisp, unmistakable step detent (PRIMITIVE_CLICK 0.68 -> PRIMITIVE_TICK 0.85 -> EFFECT_CLICK)
 * - "chart" : Light, clean data-point crossing tick (PRIMITIVE_TICK 0.55 -> EFFECT_TICK)
 * - "type"  : Phase 6.3-A upgraded rhythmic typewriter pulse — clearly perceptible one tier above
 *             legacy LOW_TICK(0.45), yet gentler than chart(0.55) and slider(CLICK 0.68):
 *             PRIMITIVE_TICK(0.48) -> PRIMITIVE_LOW_TICK(0.75) -> ONE_SHOT(10ms, 108/96)
 *
 * System settings compliance:
 * - On Android 13+ (API 33+): VibrationAttributes.USAGE_TOUCH delegates directly to OS Touch Feedback
 *   enablement & intensity (avoids deprecated HAPTIC_FEEDBACK_ENABLED false-negatives on ColorOS 15/16).
 * - On Android 9–12 (API 28–32): explicitly checks Settings.System.HAPTIC_FEEDBACK_ENABLED.
 */
internal object HapticProfileConstants {
    const val SLIDER_CLICK_SCALE = 0.68f
    const val SLIDER_TICK_SCALE = 0.85f
    const val CHART_TICK_SCALE = 0.55f
    // Phase 6.3-A: upgraded one notch for clear, tactile typewriter feel on linear motors
    const val TYPE_TICK_SCALE = 0.48f
    const val TYPE_LOW_TICK_FALLBACK_SCALE = 0.75f
    const val TYPE_ONESHOT_API29_MS = 10L
    const val TYPE_ONESHOT_API29_AMP = 108
    const val TYPE_ONESHOT_API28_MS = 10L
    const val TYPE_ONESHOT_API28_AMP = 96
}

internal class NativeHaptics(private val context: Context) {
    companion object {
        private const val TAG = "VitaVizHaptic"
    }

    private val vibrator: Vibrator? by lazy {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(VibratorManager::class.java)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }

    private fun isLegacyHapticsEnabled(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            // Android 13+ enforces touch haptics toggle & strength natively via USAGE_TOUCH.
            return true
        }
        return runCatching {
            @Suppress("DEPRECATION")
            Settings.System.getInt(
                context.contentResolver,
                Settings.System.HAPTIC_FEEDBACK_ENABLED,
                1,
            ) != 0
        }.getOrDefault(true)
    }

    fun perform(kind: String, fallbackView: View?): Boolean {
        if (!isLegacyHapticsEnabled()) {
            Log.d(TAG, "skip kind=$kind reason=system_disabled")
            return false
        }

        if (kind == "send") {
            val feedback = if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM
                else HapticFeedbackConstants.KEYBOARD_TAP
            return fallbackView?.performHapticFeedback(feedback) == true
        }
        val vib = vibrator
        if (vib != null && vib.hasVibrator()) {
            val built = buildEffect(vib, kind)
            if (built != null) {
                val (effect, label) = built
                val triggered = runCatching {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        val attrs = VibrationAttributes.Builder()
                            .setUsage(VibrationAttributes.USAGE_TOUCH)
                            .build()
                        vib.vibrate(effect, attrs)
                    } else {
                        @Suppress("DEPRECATION")
                        vib.vibrate(effect)
                    }
                    true
                }.getOrDefault(false)
                if (triggered) {
                    Log.d(TAG, "vibrate kind=$kind effect=$label api=${Build.VERSION.SDK_INT}")
                    return true
                }
            }
        }

        val viewOk = fallbackView?.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK) == true
        Log.d(TAG, "fallback_view kind=$kind ok=$viewOk")
        return viewOk
    }

    private fun buildEffect(vib: Vibrator, kind: String): Pair<VibrationEffect, String>? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            when (kind) {
                "slider" -> {
                    if (vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_CLICK)) {
                        return VibrationEffect.startComposition()
                            .addPrimitive(
                                VibrationEffect.Composition.PRIMITIVE_CLICK,
                                HapticProfileConstants.SLIDER_CLICK_SCALE,
                            )
                            .compose() to "PRIMITIVE_CLICK(0.68)"
                    }
                    if (vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)) {
                        return VibrationEffect.startComposition()
                            .addPrimitive(
                                VibrationEffect.Composition.PRIMITIVE_TICK,
                                HapticProfileConstants.SLIDER_TICK_SCALE,
                            )
                            .compose() to "PRIMITIVE_TICK(0.85)"
                    }
                }
                "chart" -> {
                    if (vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)) {
                        return VibrationEffect.startComposition()
                            .addPrimitive(
                                VibrationEffect.Composition.PRIMITIVE_TICK,
                                HapticProfileConstants.CHART_TICK_SCALE,
                            )
                            .compose() to "PRIMITIVE_TICK(0.55)"
                    }
                }
                "type" -> {
                    if (vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)) {
                        return VibrationEffect.startComposition()
                            .addPrimitive(
                                VibrationEffect.Composition.PRIMITIVE_TICK,
                                HapticProfileConstants.TYPE_TICK_SCALE,
                            )
                            .compose() to "PRIMITIVE_TICK(0.48)"
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                        vib.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_LOW_TICK)
                    ) {
                        return VibrationEffect.startComposition()
                            .addPrimitive(
                                VibrationEffect.Composition.PRIMITIVE_LOW_TICK,
                                HapticProfileConstants.TYPE_LOW_TICK_FALLBACK_SCALE,
                            )
                            .compose() to "PRIMITIVE_LOW_TICK(0.75)"
                    }
                }
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            return when (kind) {
                "slider" -> VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK) to "EFFECT_CLICK"
                "chart" -> VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK) to "EFFECT_TICK"
                "type" -> VibrationEffect.createOneShot(
                    HapticProfileConstants.TYPE_ONESHOT_API29_MS,
                    HapticProfileConstants.TYPE_ONESHOT_API29_AMP,
                ) to "ONE_SHOT(10,108)"
                else -> null
            }
        }

        return when (kind) {
            "slider" -> VibrationEffect.createOneShot(15L, 145) to "ONE_SHOT(15,145)"
            "chart" -> VibrationEffect.createOneShot(10L, 95) to "ONE_SHOT(10,95)"
            "type" -> VibrationEffect.createOneShot(
                HapticProfileConstants.TYPE_ONESHOT_API28_MS,
                HapticProfileConstants.TYPE_ONESHOT_API28_AMP,
            ) to "ONE_SHOT(10,96)"
            else -> null
        }
    }
}

internal class NativeHapticThrottle(
    private val clockMs: () -> Long = { android.os.SystemClock.elapsedRealtime() },
) {
    private val lastByKind = mutableMapOf<String, Long>()

    fun allow(kind: String): Boolean {
        val minInterval = when (kind) {
            "slider" -> 18L
            "chart" -> 22L
            "type" -> 75L
            "send" -> 75L
            else -> return false
        }
        val now = clockMs()
        val prev = lastByKind[kind] ?: Long.MIN_VALUE
        if (prev != Long.MIN_VALUE && now - prev < minInterval) return false
        lastByKind[kind] = now
        return true
    }
}
