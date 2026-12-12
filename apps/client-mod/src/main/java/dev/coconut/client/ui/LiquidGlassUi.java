package dev.coconut.client.ui;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gl.RenderPipelines;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.util.Identifier;

import java.awt.AlphaComposite;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.MultipleGradientPaint;
import java.awt.RadialGradientPaint;
import java.awt.RenderingHints;
import java.awt.geom.Ellipse2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;
import javax.imageio.ImageIO;

/**
 * Renders true anti-aliased Apple Liquid Glass surfaces and crisp sans-serif typography
 * via Java2D into 2x Retina NativeImageBackedTextures for Minecraft's GUI.
 */
public final class LiquidGlassUi {
    private static final int SCALE = 2;
    private static final Map<String, Identifier> CACHE = new HashMap<>();
    private static int seq = 0;

    static {
        System.setProperty("java.awt.headless", "true");
    }

    private LiquidGlassUi() {}

    public static void drawWallpaper(DrawContext ctx, Identifier tex, int screenW, int screenH, double parallaxX, double parallaxY) {
        int pad = 28;
        int w = screenW + pad * 2;
        int h = screenH + pad * 2;
        int x = (int) Math.round(-pad + parallaxX);
        int y = (int) Math.round(-pad + parallaxY);
        ctx.drawTexture(RenderPipelines.GUI_TEXTURED, tex, x, y, 0.0F, 0.0F, w, h, w, h);
    }

    public static void drawGlowOrb(DrawContext ctx, String key, int cx, int cy, int radius, Color centerColor) {
        int size = radius * 2;
        String cacheKey = "orb:" + key + ":" + size + ":" + centerColor.getRGB();
        Identifier id = CACHE.computeIfAbsent(cacheKey, k -> buildGlowOrbTexture(size, centerColor));
        ctx.drawTexture(RenderPipelines.GUI_TEXTURED, id, cx - radius, cy - radius, 0.0F, 0.0F, size, size, size, size);
    }

    private static Identifier buildGlowOrbTexture(int size, Color centerColor) {
        BufferedImage img = new BufferedImage(size * SCALE, size * SCALE, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = createHiDpi(img);
        float r = size / 2.0f;
        RadialGradientPaint paint = new RadialGradientPaint(
                r, r, r,
                new float[]{0.0f, 0.45f, 1.0f},
                new Color[]{
                        centerColor,
                        new Color(centerColor.getRed(), centerColor.getGreen(), centerColor.getBlue(), centerColor.getAlpha() / 3),
                        new Color(centerColor.getRed(), centerColor.getGreen(), centerColor.getBlue(), 0)
                },
                MultipleGradientPaint.CycleMethod.NO_CYCLE
        );
        g.setPaint(paint);
        g.fill(new Ellipse2D.Float(0, 0, size, size));
        g.dispose();
        return registerBuffered(img);
    }

    public static void drawRoundedPanel(
            DrawContext ctx,
            String key,
            int x,
            int y,
            int w,
            int h,
            int radius,
            Color topFill,
            Color bottomFill,
            Color rimColor
    ) {
        String cacheKey = "panel:" + key + ":" + w + "x" + h + ":" + radius + ":"
                + topFill.getRGB() + ":" + bottomFill.getRGB() + ":" + rimColor.getRGB();
        Identifier id = CACHE.computeIfAbsent(cacheKey, k -> buildPanelTexture(w, h, radius, topFill, bottomFill, rimColor));
        ctx.drawTexture(RenderPipelines.GUI_TEXTURED, id, x, y, 0.0F, 0.0F, w, h, w, h);
    }

    public static final class Spring {
        public double x;
        public double v;
        public double target;
        private double k;
        private double c;

        public Spring(double initial, double stiffness, double damping) {
            this.x = initial;
            this.target = initial;
            this.k = stiffness;
            this.c = damping;
        }

        public void tune(double stiffness, double damping) {
            this.k = stiffness;
            this.c = damping;
        }

        public void step(double dt) {
            double clampedDt = Math.min(dt, 1.0 / 30.0);
            // 4 substeps like DesignBookmark Motion engine for rock-solid high-stiffness springs
            double sub = clampedDt / 4.0;
            for (int i = 0; i < 4; i++) {
                double a = -k * (x - target) - c * v;
                v += a * sub;
                x += v * sub;
            }
        }
    }

    public static void drawPlayPauseButton(DrawContext ctx, int x, int y, int size, boolean playing, boolean hovered) {
        drawColoredPlayPauseButton(ctx, x, y, size, playing, hovered, new Color(56, 88, 238));
    }

    public static void drawColoredPlayPauseButton(DrawContext ctx, int x, int y, int size, boolean playing, boolean hovered, Color accent) {
        String cacheKey = "pp:" + size + ":" + playing + ":" + hovered + ":" + accent.getRGB();
        Identifier id = CACHE.computeIfAbsent(cacheKey, k -> buildPlayPauseTexture(size, playing, hovered, accent));
        ctx.drawTexture(RenderPipelines.GUI_TEXTURED, id, x, y, 0.0F, 0.0F, size, size, size, size);
    }

    private static Identifier buildPlayPauseTexture(int size, boolean playing, boolean hovered, Color accent) {
        BufferedImage img = new BufferedImage(size * SCALE, size * SCALE, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = createHiDpi(img);
        Ellipse2D.Float circle = new Ellipse2D.Float(0.5f, 0.5f, size - 1f, size - 1f);
        int r = Math.min(255, accent.getRed() + (hovered ? 24 : 0));
        int gr = Math.min(255, accent.getGreen() + (hovered ? 24 : 0));
        int b = Math.min(255, accent.getBlue() + (hovered ? 24 : 0));
        g.setColor(new Color(r, gr, b, hovered ? 248 : 228));
        g.fill(circle);
        g.setColor(Color.WHITE);
        if (playing) {
            float bw = Math.max(1.8f, size * 0.11f);
            float bh = size * 0.40f;
            float top = (size - bh) / 2.0f;
            g.fill(new RoundRectangle2D.Float(size * 0.34f, top, bw, bh, 1.5f, 1.5f));
            g.fill(new RoundRectangle2D.Float(size * 0.54f, top, bw, bh, 1.5f, 1.5f));
        } else {
            int[] px = {(int) (size * 0.39f), (int) (size * 0.39f), (int) (size * 0.72f)};
            int[] py = {(int) (size * 0.28f), (int) (size * 0.72f), (int) (size * 0.50f)};
            g.fillPolygon(px, py, 3);
        }
        g.dispose();
        return registerBuffered(img);
    }

    public static void drawSegmentedControl(
            DrawContext ctx,
            String leftLabel,
            String rightLabel,
            boolean rightActive,
            int x,
            int y,
            int w,
            int h,
            boolean leftHover,
            boolean rightHover
    ) {
        String key = "seg:" + leftLabel + ":" + rightLabel + ":" + rightActive + ":" + w + "x" + h + ":" + leftHover + ":" + rightHover;
        Identifier id = CACHE.computeIfAbsent(key, k -> buildSegmentedTexture(leftLabel, rightLabel, rightActive, w, h, leftHover, rightHover));
        ctx.drawTexture(RenderPipelines.GUI_TEXTURED, id, x, y, 0.0F, 0.0F, w, h, w, h);
    }

    private static Identifier buildSegmentedTexture(
            String leftLabel,
            String rightLabel,
            boolean rightActive,
            int w,
            int h,
            boolean leftHover,
            boolean rightHover
    ) {
        BufferedImage img = new BufferedImage(w * SCALE, h * SCALE, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = createHiDpi(img);
        RoundRectangle2D.Float bg = new RoundRectangle2D.Float(0.5f, 0.5f, w - 1f, h - 1f, 9f, 9f);
        g.setColor(new Color(8, 11, 20, 145));
        g.fill(bg);

        float halfW = (w - 4f) / 2f;
        float ax = rightActive ? (2f + halfW) : 2f;
        RoundRectangle2D.Float activePill = new RoundRectangle2D.Float(ax, 2f, halfW, h - 4f, h - 4f, h - 4f);
        g.setPaint(new GradientPaint(0, 0, new Color(255, 255, 255, 52), 0, h, new Color(255, 255, 255, 30)));
        g.fill(activePill);
        g.setStroke(new BasicStroke(0.8f));
        g.setColor(new Color(255, 255, 255, 58));
        g.draw(activePill);

        g.setFont(uiFont(9, Font.BOLD));
        FontMetrics fm = g.getFontMetrics();
        int ty = (h - fm.getHeight()) / 2 + fm.getAscent();

        int lw = fm.stringWidth(leftLabel);
        g.setColor(!rightActive ? Color.WHITE : (leftHover ? new Color(220, 228, 242) : new Color(152, 165, 188)));
        g.drawString(leftLabel, (int) (2f + (halfW - lw) / 2f), ty);

        int rw = fm.stringWidth(rightLabel);
        g.setColor(rightActive ? Color.WHITE : (rightHover ? new Color(220, 228, 242) : new Color(152, 165, 188)));
        g.drawString(rightLabel, (int) (2f + halfW + (halfW - rw) / 2f), ty);

        g.dispose();
        return registerBuffered(img);
    }

    public static void drawPillButtonScaled(
            DrawContext ctx,
            String label,
            int x,
            int y,
            int w,
            int h,
            boolean primary,
            boolean hovered,
            double scale
    ) {
        String cacheKey = "btn:" + label + ":" + w + "x" + h + ":" + primary + ":" + hovered;
        Identifier id = CACHE.computeIfAbsent(cacheKey, k -> buildButtonTexture(label, w, h, primary, hovered));
        int dw = (int) Math.round(w * scale);
        int dh = (int) Math.round(h * scale);
        int dx = x + (w - dw) / 2;
        int dy = y + (h - dh) / 2;
        ctx.drawTexture(RenderPipelines.GUI_TEXTURED, id, dx, dy, 0.0F, 0.0F, dw, dh, dw, dh);
    }

    public static void drawPillButton(
            DrawContext ctx,
            String label,
            int x,
            int y,
            int w,
            int h,
            boolean primary,
            boolean hovered
    ) {
        String cacheKey = "btn:" + label + ":" + w + "x" + h + ":" + primary + ":" + hovered;
        Identifier id = CACHE.computeIfAbsent(cacheKey, k -> buildButtonTexture(label, w, h, primary, hovered));
        ctx.drawTexture(RenderPipelines.GUI_TEXTURED, id, x, y, 0.0F, 0.0F, w, h, w, h);
    }

    public static int measureTextWidth(String text, int fontSize, int weight) {
        String cacheKey = "txt:" + text + ":" + fontSize + ":" + weight + ":" + Color.WHITE.getRGB();
        TextTexture entry = TEXT_CACHE.computeIfAbsent(cacheKey, k -> buildTextTexture(text, fontSize, weight, Color.WHITE));
        return entry.width;
    }

    public static void drawTextTex(
            DrawContext ctx,
            String text,
            int x,
            int y,
            int fontSize,
            int weight,
            Color color,
            boolean centered
    ) {
        String cacheKey = "txt:" + text + ":" + fontSize + ":" + weight + ":" + color.getRGB();
        TextTexture entry = TEXT_CACHE.computeIfAbsent(cacheKey, k -> buildTextTexture(text, fontSize, weight, color));
        int drawX = centered ? x - entry.width / 2 : x;
        ctx.drawTexture(RenderPipelines.GUI_TEXTURED, entry.id, drawX, y, 0.0F, 0.0F, entry.width, entry.height, entry.width, entry.height);
    }

    private static final Map<String, TextTexture> TEXT_CACHE = new HashMap<>();

    public record CoverVisual(Identifier texId, Color accent) {}

    public static CoverVisual loadCoverFromBytes(byte[] pngOrJpgBytes, int size, int radius) {
        try (var bis = new ByteArrayInputStream(pngOrJpgBytes)) {
            BufferedImage src = ImageIO.read(bis);
            if (src == null) return null;
            return buildRoundedVisual(src, size, radius);
        } catch (Throwable t) {
            return null;
        }
    }

    public static CoverVisual loadCoverFromFile(Path path, int size, int radius) {
        try {
            if (!Files.exists(path)) return null;
            return loadCoverFromBytes(Files.readAllBytes(path), size, radius);
        } catch (Throwable t) {
            return null;
        }
    }

    private static CoverVisual buildRoundedVisual(BufferedImage src, int outSize, int radius) {
        Color accent = extractAccentColor(src);
        BufferedImage out = new BufferedImage(outSize * SCALE, outSize * SCALE, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = createHiDpi(out);
        g.setClip(new RoundRectangle2D.Float(0, 0, outSize, outSize, radius, radius));
        g.drawImage(src, 0, 0, outSize, outSize, null);
        g.dispose();
        return new CoverVisual(registerBuffered(out), accent);
    }

    private static Color extractAccentColor(BufferedImage img) {
        int w = img.getWidth();
        int h = img.getHeight();
        int stepX = Math.max(1, w / 24);
        int stepY = Math.max(1, h / 24);
        long sumR = 0, sumG = 0, sumB = 0, weightSum = 0;
        for (int y = 0; y < h; y += stepY) {
            for (int x = 0; x < w; x += stepX) {
                int argb = img.getRGB(x, y);
                int a = (argb >>> 24) & 0xFF;
                if (a < 128) continue;
                int r = (argb >>> 16) & 0xFF;
                int g = (argb >>> 8) & 0xFF;
                int b = argb & 0xFF;
                int max = Math.max(r, Math.max(g, b));
                int min = Math.min(r, Math.min(g, b));
                int sat = max - min;
                int lum = (r * 3 + g * 6 + b) / 10;
                if (lum < 25 || lum > 235) continue;
                long wgt = 1 + (long) sat * sat / 64;
                sumR += r * wgt;
                sumG += g * wgt;
                sumB += b * wgt;
                weightSum += wgt;
            }
        }
        if (weightSum == 0) return new Color(58, 102, 246);
        int r = (int) (sumR / weightSum);
        int g = (int) (sumG / weightSum);
        int b = (int) (sumB / weightSum);
        int sat = Math.max(r, Math.max(g, b)) - Math.min(r, Math.min(g, b));
        if (sat < 28) return new Color(58, 102, 246);
        return new Color(Math.min(255, Math.max(35, r)), Math.min(255, Math.max(35, g)), Math.min(255, Math.max(35, b)));
    }

    private record TextTexture(Identifier id, int width, int height) {}

    private static Identifier registerBuffered(BufferedImage img) {
        int w = img.getWidth();
        int h = img.getHeight();
        NativeImage nativeImg = new NativeImage(NativeImage.Format.RGBA, w, h, false);
        for (int py = 0; py < h; py++) {
            for (int px = 0; px < w; px++) {
                int argb = img.getRGB(px, py);
                nativeImg.setColorArgb(px, py, argb);
            }
        }
        String texName = "coconut_ui_" + (++seq);
        Identifier id = Identifier.of("coconut-client", "dynamic/" + texName);
        MinecraftClient.getInstance().getTextureManager().registerTexture(id, new NativeImageBackedTexture(() -> texName, nativeImg));
        return id;
    }

    private static Graphics2D createHiDpi(BufferedImage img) {
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS, RenderingHints.VALUE_FRACTIONALMETRICS_ON);
        g.scale(SCALE, SCALE);
        return g;
    }

    private static Font loadedInter;
    private static Font loadedOutfitBold;

    private static Font uiFont(int size, int style) {
        try {
            if (loadedInter == null) {
                try (var is = LiquidGlassUi.class.getResourceAsStream("/assets/coconut-client/fonts/Inter.ttf")) {
                    if (is != null) loadedInter = Font.createFont(Font.TRUETYPE_FONT, is);
                }
            }
            if (loadedOutfitBold == null) {
                try (var is = LiquidGlassUi.class.getResourceAsStream("/assets/coconut-client/fonts/Outfit-Bold.ttf")) {
                    if (is != null) loadedOutfitBold = Font.createFont(Font.TRUETYPE_FONT, is);
                }
            }
            if ((style & Font.BOLD) != 0 && loadedOutfitBold != null) {
                return loadedOutfitBold.deriveFont(Font.PLAIN, (float) size);
            }
            if (loadedInter != null) {
                return loadedInter.deriveFont(style, (float) size);
            }
        } catch (Throwable ignored) {}
        return new Font("Segoe UI", style, size);
    }

    private static Identifier buildPanelTexture(
            int w,
            int h,
            int radius,
            Color topFill,
            Color bottomFill,
            Color rimColor
    ) {
        BufferedImage img = new BufferedImage(w * SCALE, h * SCALE, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = createHiDpi(img);

        RoundRectangle2D.Float shape = new RoundRectangle2D.Float(0.5f, 0.5f, w - 1f, h - 1f, radius, radius);
        g.setPaint(new GradientPaint(0, 0, topFill, 0, h, bottomFill));
        g.fill(shape);

        if (rimColor.getAlpha() > 0) {
            g.setStroke(new BasicStroke(1.0f));
            g.setColor(rimColor);
            g.draw(shape);
            // Ultra-subtle top specular highlight only when rim is active
            g.setComposite(AlphaComposite.SrcOver);
            g.setPaint(new GradientPaint(0, 0, new Color(255, 255, 255, 12), 0, Math.min(18, h / 2f), new Color(255, 255, 255, 0)));
            g.draw(new RoundRectangle2D.Float(1.0f, 1.0f, w - 2f, h - 2f, Math.max(2f, radius - 1f), Math.max(2f, radius - 1f)));
        }

        g.dispose();
        return registerBuffered(img);
    }

    private static Identifier buildButtonTexture(
            String label,
            int w,
            int h,
            boolean primary,
            boolean hovered
    ) {
        BufferedImage img = new BufferedImage(w * SCALE, h * SCALE, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = createHiDpi(img);

        float r = h; // pure Apple pill radius
        RoundRectangle2D.Float pill = new RoundRectangle2D.Float(0.5f, 0.5f, w - 1f, h - 1f, r, r);

        if (primary) {
            Color c1 = hovered ? new Color(255, 255, 255, 255) : new Color(255, 255, 255, 242);
            Color c2 = hovered ? new Color(242, 246, 252, 255) : new Color(232, 237, 245, 242);
            g.setPaint(new GradientPaint(0, 0, c1, 0, h, c2));
            g.fill(pill);
        } else {
            Color c1 = hovered ? new Color(255, 255, 255, 34) : new Color(255, 255, 255, 16);
            Color c2 = hovered ? new Color(255, 255, 255, 22) : new Color(255, 255, 255, 10);
            g.setPaint(new GradientPaint(0, 0, c1, 0, h, c2));
            g.fill(pill);
            if (hovered) {
                g.setStroke(new BasicStroke(1.0f));
                g.setColor(new Color(255, 255, 255, 36));
                g.draw(pill);
            }
        }

        int fontSize = h >= 26 ? 11 : (h >= 21 ? 10 : 9);
        g.setFont(uiFont(fontSize, Font.BOLD));
        FontMetrics fm = g.getFontMetrics();
        int tw = fm.stringWidth(label);
        int tx = (w - tw) / 2;
        int ty = (h - fm.getHeight()) / 2 + fm.getAscent();
        g.setColor(primary ? new Color(12, 14, 20) : Color.WHITE);
        g.drawString(label, tx, ty);

        g.dispose();
        return registerBuffered(img);
    }

    private static TextTexture buildTextTexture(String text, int fontSize, int weight, Color color) {
        BufferedImage probe = new BufferedImage(4, 4, BufferedImage.TYPE_INT_ARGB);
        Graphics2D pg = probe.createGraphics();
        pg.setFont(uiFont(fontSize, weight));
        FontMetrics fm = pg.getFontMetrics();
        int w = Math.max(4, fm.stringWidth(text) + 4);
        int h = Math.max(4, fm.getHeight() + 2);
        int ascent = fm.getAscent();
        pg.dispose();

        BufferedImage img = new BufferedImage(w * SCALE, h * SCALE, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = createHiDpi(img);
        g.setFont(uiFont(fontSize, weight));
        g.setColor(color);
        g.drawString(text, 2, ascent + 1);
        g.dispose();

        return new TextTexture(registerBuffered(img), w, h);
    }
}
