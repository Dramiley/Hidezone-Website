(function (root, factory) {
    var api = factory();
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.HideZoneCampaign = api;
    }
})(typeof window !== "undefined" ? window : null, function () {
    var APPLE_APP_ID = "6759913726";
    // Paste your numeric Apple Provider Token (pt) from App Store Connect -> App Analytics -> Campaigns.
    // Leave empty until set; iOS will safely fall back to the standard App Store URL without breaking redirects.
    var APPLE_PROVIDER_TOKEN = "128609243";
    // Paste the deployed URL of `track_download_click` from `firebase deploy --only functions:track_download_click`.
    // Leave empty until deployed; redirects work normally without click tracking.
    var CLICK_TRACKER_URL = "https://us-central1-hidezone.cloudfunctions.net/track_download_click";
    var ANDROID_PACKAGE_ID = "com.hidezone.hidezone";
    var DEFAULT_IOS_URL = "https://apps.apple.com/us/app/hidezone-gps-hide-seek/id" + APPLE_APP_ID;
    var DEFAULT_ANDROID_URL = "https://play.google.com/store/apps/details?id=" + ANDROID_PACKAGE_ID;
    var DEFAULT_FALLBACK_URL = "https://hidezone.app";
    var DEFAULT_SOURCE = "influencer";
    var DEFAULT_MEDIUM = "download_link";

    function sanitizeToken(raw, maxLen) {
        if (!raw) {
            return "";
        }
        return String(raw)
            .trim()
            .toLowerCase()
            .replace(/\s+/g, "_")
            .replace(/[^a-z0-9_-]/g, "")
            .slice(0, maxLen);
    }

    function parseCampaignParams(search) {
        var queryString = typeof search === "string"
            ? search
            : (typeof window !== "undefined" && window.location ? window.location.search : "");
        var searchParams = new URLSearchParams(queryString);
        var campaign = sanitizeToken(
            searchParams.get("ref") || searchParams.get("c") || searchParams.get("utm_campaign"),
            40
        );
        var explicitSource = sanitizeToken(
            searchParams.get("source") || searchParams.get("utm_source"),
            40
        );
        var explicitMedium = sanitizeToken(
            searchParams.get("medium") || searchParams.get("utm_medium"),
            40
        );

        return {
            campaign: campaign,
            source: explicitSource || DEFAULT_SOURCE,
            medium: explicitMedium || DEFAULT_MEDIUM,
            hasExplicitSource: !!explicitSource,
            hasExplicitMedium: !!explicitMedium
        };
    }

    function buildIosUrl(params, providerTokenOverride) {
        var rawToken = typeof providerTokenOverride === "string"
            ? providerTokenOverride
            : APPLE_PROVIDER_TOKEN;
        var token = rawToken ? rawToken.trim() : "";

        if (params && params.campaign && /^\d+$/.test(token)) {
            return (
                "https://apps.apple.com/app/apple-store/id" +
                APPLE_APP_ID +
                "?pt=" +
                token +
                "&ct=" +
                encodeURIComponent(params.campaign) +
                "&mt=8"
            );
        }

        return DEFAULT_IOS_URL;
    }

    function buildAndroidUrl(params) {
        if (params && params.campaign) {
            var referrer =
                "utm_source=" +
                (params.source || DEFAULT_SOURCE) +
                "&utm_medium=" +
                (params.medium || DEFAULT_MEDIUM) +
                "&utm_campaign=" +
                params.campaign;

            return DEFAULT_ANDROID_URL + "&referrer=" + encodeURIComponent(referrer);
        }

        return DEFAULT_ANDROID_URL;
    }

    function buildFallbackUrl(params) {
        if (params && params.campaign) {
            var queryParts = ["ref=" + encodeURIComponent(params.campaign)];
            if (params.hasExplicitSource) {
                queryParts.push("source=" + encodeURIComponent(params.source));
            }
            if (params.hasExplicitMedium) {
                queryParts.push("medium=" + encodeURIComponent(params.medium));
            }
            return DEFAULT_FALLBACK_URL + "/?" + queryParts.join("&");
        }

        return DEFAULT_FALLBACK_URL;
    }

    function normalizePlatform(platform) {
        var cleaned = typeof platform === "string" ? platform.trim().toLowerCase() : "";
        if (cleaned === "ios" || cleaned === "android" || cleaned === "desktop") {
            return cleaned;
        }
        return "other";
    }

    function buildClickTrackUrl(params, platform, endpointOverride) {
        var rawEndpoint = typeof endpointOverride === "string"
            ? endpointOverride
            : CLICK_TRACKER_URL;
        var endpoint = rawEndpoint ? rawEndpoint.trim() : "";

        if (!params || !params.campaign || !/^https:\/\//i.test(endpoint)) {
            return "";
        }

        var separator = endpoint.indexOf("?") === -1 ? "?" : "&";
        return (
            endpoint +
            separator +
            "ref=" +
            encodeURIComponent(params.campaign) +
            "&platform=" +
            encodeURIComponent(normalizePlatform(platform))
        );
    }

    function trackDownloadClick(params, platform, endpointOverride) {
        var url = buildClickTrackUrl(params, platform, endpointOverride);
        if (!url) {
            return false;
        }

        try {
            if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
                if (navigator.sendBeacon(url)) {
                    return true;
                }
            }
        } catch (err) {
            // Fall through to keepalive fetch fallback.
        }

        if (typeof fetch === "function") {
            try {
                fetch(url, { method: "POST", mode: "no-cors", keepalive: true }).catch(function () {});
                return true;
            } catch (err2) {
                return false;
            }
        }

        return false;
    }

    function applyCampaignToStoreLinks(rootDocument, search) {
        var doc = rootDocument || (typeof document !== "undefined" ? document : null);
        if (!doc || !doc.querySelectorAll) {
            return;
        }

        var params = parseCampaignParams(search);
        if (!params.campaign) {
            return;
        }

        var iosUrl = buildIosUrl(params);
        var androidUrl = buildAndroidUrl(params);

        var iosLinks = doc.querySelectorAll('a[href^="https://apps.apple.com/"]');
        for (var i = 0; i < iosLinks.length; i++) {
            iosLinks[i].setAttribute("href", iosUrl);
        }

        var androidLinks = doc.querySelectorAll('a[href^="https://play.google.com/store/apps/details"]');
        for (var j = 0; j < androidLinks.length; j++) {
            androidLinks[j].setAttribute("href", androidUrl);
        }
    }

    return {
        DEFAULT_IOS_URL: DEFAULT_IOS_URL,
        DEFAULT_ANDROID_URL: DEFAULT_ANDROID_URL,
        DEFAULT_FALLBACK_URL: DEFAULT_FALLBACK_URL,
        sanitizeToken: sanitizeToken,
        parseCampaignParams: parseCampaignParams,
        buildIosUrl: buildIosUrl,
        buildAndroidUrl: buildAndroidUrl,
        buildFallbackUrl: buildFallbackUrl,
        buildClickTrackUrl: buildClickTrackUrl,
        trackDownloadClick: trackDownloadClick,
        applyCampaignToStoreLinks: applyCampaignToStoreLinks
    };
});
