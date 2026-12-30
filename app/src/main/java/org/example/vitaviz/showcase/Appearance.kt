package org.example.vitaviz.showcase

import android.content.Context
import android.content.res.Configuration

internal fun Context.darkAppearance(config: Configuration = resources.configuration): Boolean =
    when (getSharedPreferences("appearance", Context.MODE_PRIVATE).getString("mode", "system")) {
        "dark" -> true
        "light" -> false
        else -> (config.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    }
