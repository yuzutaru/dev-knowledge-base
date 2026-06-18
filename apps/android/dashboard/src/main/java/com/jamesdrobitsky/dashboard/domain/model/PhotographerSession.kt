package com.jamesdrobitsky.dashboard.domain.model

data class PhotographerSession(
    val id: String,
    val surfSpotId: String,
    val surfDate: String,
    val timeOfDay: String,
    val singlePhotoPriceCents: Int,
    val currency: String,
    val bundleTiers: List<BundleTier>,
    val items: List<PhotographerMedia> = emptyList(),
    val surfSpot: SurfSpot? = null,
    val spotName: String? = null,
    val spotFlag: String? = null,
    val mediaCount: Long? = null,
    val latestCapturedAt: String? = null,
    val previewImagePath: String? = null
) {
    val photoCount: Int get() = if (items.isNotEmpty()) items.count { it.mediaType == "photo" } else mediaCount?.toInt() ?: 0
    val videoCount: Int get() = if (items.isNotEmpty()) items.count { it.mediaType == "video" } else 0
    val itemCount: Int get() = if (items.isNotEmpty()) items.size else mediaCount?.toInt() ?: 0
    val bundleCount: Int get() = bundleTiers.count { it.count > 1 }
    val firstItem: PhotographerMedia? get() = items.firstOrNull()
}

fun List<PhotographerMedia>.groupedIntoSessions(resolvingSpot: (String) -> SurfSpot? = { null }): List<PhotographerSession> {
    val orderedKeys = mutableListOf<String>()
    val buckets = mutableMapOf<String, MutableList<PhotographerMedia>>()

    for (item in this) {
        val key = item.sessionId ?: "unknown"
        
        if (!buckets.containsKey(key)) {
            buckets[key] = mutableListOf()
            orderedKeys.add(key)
        }
        buckets[key]?.add(item)
    }

    return orderedKeys.mapNotNull { key ->
        val items = buckets[key] ?: return@mapNotNull null
        val first = items.first()
        val sId = first.surfSpotId ?: "unknown"
        
        // Derive date from surfDate, fallback to createdAt or capturedAt prefix
        val date = first.surfDate ?: first.createdAt?.take(10) ?: first.capturedAt?.take(10) ?: ""
        
        // Derive time of day, fallback based on capturedAt hour or default to "morning"
        val time = first.timeOfDay ?: first.capturedAt?.let { cat ->
            val tIndex = cat.indexOf('T')
            if (tIndex != -1 && cat.length > tIndex + 3) {
                val hourStr = cat.substring(tIndex + 1, tIndex + 3)
                val hour = hourStr.toIntOrNull()
                if (hour != null) {
                    if (hour in 6..11) "morning" else "afternoon"
                } else "morning"
            } else "morning"
        } ?: "morning"

        PhotographerSession(
            id = key,
            surfSpotId = sId,
            surfDate = date,
            timeOfDay = time,
            singlePhotoPriceCents = first.singlePhotoPriceCents ?: 0,
            currency = first.currency ?: "",
            bundleTiers = first.bundleTiers,
            items = items,
            surfSpot = resolvingSpot(sId),
            spotName = first.spotName,
            spotFlag = first.spotFlag
        )
    }
}
