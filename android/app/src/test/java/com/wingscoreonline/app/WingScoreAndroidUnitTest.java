package com.wingscoreonline.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.nio.file.Files;
import org.junit.Test;

public class WingScoreAndroidUnitTest {

    @Test
    public void cleanUpdateCacheDir_removesAllOldApkFiles() throws Exception {
        File tempDir = Files.createTempDirectory("ws_updates_test").toFile();
        File oldApk = new File(tempDir, "old-release.apk");
        assertTrue(oldApk.createNewFile());
        assertTrue(oldApk.exists());

        int removed = ApkUpdaterPlugin.cleanUpdateCacheDir(tempDir);
        assertEquals(1, removed);
        assertFalse(oldApk.exists());

        //noinspection ResultOfMethodCallIgnored
        tempDir.delete();
    }

    @Test
    public void updateCheckWorker_parsesVersionJsonAndComparesSemver() {
        String sample = "{\"versionName\":\"1.1.0\",\"versionCode\":5,\"highlights\":[\"Nuevo: prueba\"]}";
        UpdateCheckWorker.ParsedRelease rel = UpdateCheckWorker.parseRemoteVersionJson(sample);
        assertNotNull(rel);
        assertEquals(5, rel.versionCode);
        assertEquals("1.1.0", rel.versionName);
        assertTrue(UpdateCheckWorker.isRemoteNewer(rel, 3, "1.0.2"));
        assertFalse(UpdateCheckWorker.isRemoteNewer(rel, 5, "1.1.0"));
        assertTrue(UpdateCheckWorker.compareSemver("1.2.0", "1.1.9") > 0);
    }

    @Test
    public void buildConfig_definesExpectedVersionMetadata() {
        assertEquals("1.0.11", BuildConfig.VERSION_NAME);
        assertEquals(12, BuildConfig.VERSION_CODE);
    }

    @Test
    public void apkUpdater_allowsOnlyTrustedHttpsGithubHosts() {
        assertTrue(ApkUpdaterPlugin.isTrustedUpdateHost(
            "https://github.com/Blitzex/wingscore-online/releases/download/v1.0.5/WingScore-Online.apk"
        ));
        assertTrue(ApkUpdaterPlugin.isTrustedUpdateHost(
            "https://objects.githubusercontent.com/github-production-release-asset-123/file.apk"
        ));
        assertFalse(ApkUpdaterPlugin.isTrustedUpdateHost(
            "http://github.com/Blitzex/wingscore-online/releases/download/v1.0.4/WingScore-Online.apk"
        ));
        assertFalse(ApkUpdaterPlugin.isTrustedUpdateHost(
            "https://evil.example.com/fake.apk"
        ));
    }
}
