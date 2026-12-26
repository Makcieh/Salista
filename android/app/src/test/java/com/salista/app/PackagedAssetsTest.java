package com.salista.app;

import static org.junit.Assert.*;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.Test;

public class PackagedAssetsTest {
    @Test
    public void syncedAppHasItsEntrypointAndBundle() throws Exception {
        Path assets = Path.of("src/main/assets");
        String config = new String(Files.readAllBytes(assets.resolve("capacitor.config.json")), StandardCharsets.UTF_8);
        assertTrue(config.contains("\"com.salista.app\""));
        Path web = assets.resolve("public");
        String page = new String(Files.readAllBytes(web.resolve("index.html")), StandardCharsets.UTF_8);
        assertTrue(page.contains("id=\"root\""));
        Matcher scripts = Pattern.compile("src=\"/(assets/[^\"]+[.]js)\"").matcher(page);
        assertTrue("Missing web bundle in index.html", scripts.find());
        assertTrue(Files.size(web.resolve(scripts.group(1))) > 0);
    }
}
