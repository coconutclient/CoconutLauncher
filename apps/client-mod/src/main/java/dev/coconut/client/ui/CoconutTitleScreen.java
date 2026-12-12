package dev.coconut.client.ui;

import dev.coconut.api.CoconutApi;
import dev.coconut.client.lobby.CoconutLobbyScene;
import net.minecraft.client.gl.RenderPipelines;
import net.minecraft.client.gui.Click;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.PlayerSkinDrawer;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.entity.player.SkinTextures;
import net.minecraft.client.gui.screen.multiplayer.ConnectScreen;
import net.minecraft.client.gui.screen.multiplayer.MultiplayerScreen;
import net.minecraft.client.gui.screen.option.OptionsScreen;
import net.minecraft.client.gui.screen.world.SelectWorldScreen;
import net.minecraft.client.network.ServerAddress;
import net.minecraft.client.network.ServerInfo;
import net.minecraft.client.option.ServerList;
import net.minecraft.client.render.LightmapTextureManager;
import net.minecraft.client.render.entity.state.PlayerEntityRenderState;
import net.minecraft.client.sound.PositionedSoundInstance;
import net.minecraft.client.util.DefaultSkinHelper;
import net.minecraft.entity.EntityType;
import net.minecraft.sound.SoundEvents;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;
import org.joml.Quaternionf;
import org.joml.Vector3f;

import java.awt.Color;
import java.awt.Font;
import java.util.UUID;

public class CoconutTitleScreen extends Screen {
    private static final Identifier BG_HERO = Identifier.of("coconut-client", "textures/bg-hero.png");
    private static final Identifier LOGO_TEX = Identifier.of("coconut-client", "textures/logo.png");

    private double smoothPx = 0;
    private double smoothPy = 0;
    private long lastFrameNs = System.nanoTime();

    private boolean playMultiplayer = true;
    private boolean showTipCard = true;
    private boolean ambientPlaying = false;
    private boolean rewardClaimed = false;
    private int selectedServerIdx = 0;

    private static final String[] SERVERS = {"GommeHD.net", "play.hypixel.net"};

    private final LiquidGlassUi.Spring glowX = new LiquidGlassUi.Spring(400, 140, 18);
    private final LiquidGlassUi.Spring glowY = new LiquidGlassUi.Spring(220, 140, 18);
    private final LiquidGlassUi.Spring rippleRadius = new LiquidGlassUi.Spring(0, 160, 18);
    private double rippleX = -100;
    private double rippleY = -100;
    private long rippleAtMs = 0;

    private final double[][] motes = new double[20][4];
    private boolean motesInit = false;

    private final LiquidGlassUi.Spring playBtnSpring = new LiquidGlassUi.Spring(1.0, 420, 24);
    private final LiquidGlassUi.Spring tabPillA = new LiquidGlassUi.Spring(0, 620, 40);
    private final LiquidGlassUi.Spring tabPillB = new LiquidGlassUi.Spring(54, 620, 40);
    private int currentTabTarget = 0;
    private boolean tabPillInit = false;

    private String mediaTitle = "Coconut Ambient";
    private String mediaSub = "Nichts aktiv · Spotify / Browser";
    private String mediaLastKey = "";
    private int mediaPosSec = 0;
    private int mediaEndSec = 0;
    private boolean mediaHasSession = false;
    private long lastMediaPollMs = 0;
    private volatile boolean mediaPollRunning = false;
    private LiquidGlassUi.CoverVisual mediaCover = null;

    private static final class ServerVisualEntry {
        final String name;
        final String address;
        volatile LiquidGlassUi.CoverVisual visual;

        ServerVisualEntry(String name, String address, LiquidGlassUi.CoverVisual visual) {
            this.name = name;
            this.address = address;
            this.visual = visual;
        }
    }

    private final java.util.List<ServerVisualEntry> serverEntries = new java.util.ArrayList<>();
    private final ServerVisualEntry featuredServer = new ServerVisualEntry("Featured", "cavefight.de", null);
    private boolean serversLoaded = false;

    public CoconutTitleScreen() {
        super(Text.literal("Coconut Client"));
    }

    @Override
    protected void init() {
        this.lastFrameNs = System.nanoTime();
        this.tabPillInit = false;
        CoconutLobbyScene.ensureActive();
        pollNowPlaying();
        loadServersOnce();
    }

    private void loadServersOnce() {
        if (serversLoaded || this.client == null) return;
        serversLoaded = true;
        serverEntries.clear();
        try {
            ServerList list = new ServerList(this.client);
            list.loadFile();
            int count = Math.min(4, list.size());
            for (int i = 0; i < count; i++) {
                ServerInfo info = list.get(i);
                LiquidGlassUi.CoverVisual vis = null;
                byte[] fav = info.getFavicon();
                if (fav != null && fav.length > 0) {
                    vis = LiquidGlassUi.loadCoverFromBytes(fav, 32, 8);
                }
                ServerVisualEntry entry = new ServerVisualEntry(info.name, info.address, vis);
                serverEntries.add(entry);
                if (vis == null) fetchServerIconAsync(entry);
            }
        } catch (Throwable ignored) {}
        if (serverEntries.isEmpty()) {
            for (String addr : SERVERS) {
                ServerVisualEntry entry = new ServerVisualEntry(addr, addr, null);
                serverEntries.add(entry);
                fetchServerIconAsync(entry);
            }
        }
        if (selectedServerIdx >= serverEntries.size()) selectedServerIdx = 0;
        if (featuredServer.visual == null) fetchServerIconAsync(featuredServer);
    }

    private void fetchServerIconAsync(ServerVisualEntry entry) {
        java.util.concurrent.CompletableFuture.runAsync(() -> {
            try {
                var http = java.net.http.HttpClient.newBuilder()
                    .followRedirects(java.net.http.HttpClient.Redirect.NORMAL)
                    .build();
                var req = java.net.http.HttpRequest.newBuilder(
                    java.net.URI.create("https://api.mcsrvstat.us/icon/" + java.net.URLEncoder.encode(entry.address, java.nio.charset.StandardCharsets.UTF_8))
                ).GET().build();
                var resp = http.send(req, java.net.http.HttpResponse.BodyHandlers.ofByteArray());
                if (resp.statusCode() == 200 && resp.body().length > 100 && this.client != null) {
                    byte[] bytes = resp.body();
                    this.client.execute(() -> {
                        LiquidGlassUi.CoverVisual vis = LiquidGlassUi.loadCoverFromBytes(bytes, 32, 8);
                        if (vis != null) entry.visual = vis;
                    });
                }
            } catch (Throwable ignored) {}
        });
    }

    private void pollNowPlaying() {
        long now = System.currentTimeMillis();
        if (now - lastMediaPollMs < 2000L) return;
        lastMediaPollMs = now;
        try {
            String appData = System.getenv("APPDATA");
            if (appData != null) {
                java.nio.file.Path file = java.nio.file.Path.of(appData, "CoconutClient", "now_playing.json");
                if (java.nio.file.Files.exists(file)) {
                    long ageMs = now - java.nio.file.Files.getLastModifiedTime(file).toMillis();
                    if (ageMs < 15000L) {
                        String raw = java.nio.file.Files.readString(file, java.nio.charset.StandardCharsets.UTF_8).trim();
                        applyNowPlayingJson(raw);
                        return;
                    }
                }
            }
        } catch (Throwable ignored) {}

        // Fallback: query Windows SMTC directly in background if launcher hasn't written now_playing.json
        if (!mediaPollRunning && System.getProperty("os.name", "").toLowerCase().contains("win")) {
            mediaPollRunning = true;
            java.util.concurrent.CompletableFuture.runAsync(() -> {
                try {
                    String ps = "Add-Type -AssemblyName System.Runtime.WindowsRuntime; "
                        + "$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]; "
                        + "Function Await($t,$r){ $m=$asTaskGeneric.MakeGenericMethod($r); $nt=$m.Invoke($null,@($t)); $nt.Wait(-1)|Out-Null; $nt.Result }; "
                        + "[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]|Out-Null; "
                        + "$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]); "
                        + "$cur = $mgr.GetCurrentSession(); "
                        + "if($cur){ $p = Await ($cur.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]); $pb=$cur.GetPlaybackInfo(); "
                        + "[PSCustomObject]@{app=$cur.SourceAppUserModelId;title=$p.Title;artist=$p.Artist;status=$pb.PlaybackStatus.ToString()}|ConvertTo-Json -Compress } else { '{}' }";
                    String enc = java.util.Base64.getEncoder().encodeToString(ps.getBytes(java.nio.charset.StandardCharsets.UTF_16LE));
                    Process proc = new ProcessBuilder("powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-EncodedCommand", enc).start();
                    String out = new String(proc.getInputStream().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8).trim();
                    proc.waitFor();
                    if (out.startsWith("{")) {
                        applyNowPlayingJson(out);
                    }
                } catch (Throwable ignored) {
                } finally {
                    mediaPollRunning = false;
                }
            });
        }
    }

    private void applyNowPlayingJson(String raw) {
        if (raw == null || raw.isEmpty() || "{}".equals(raw)) {
            this.mediaHasSession = false;
            return;
        }
        try {
            var obj = com.google.gson.JsonParser.parseString(raw).getAsJsonObject();
            String title = obj.has("title") && !obj.get("title").isJsonNull() ? obj.get("title").getAsString().trim() : "";
            String artist = obj.has("artist") && !obj.get("artist").isJsonNull() ? obj.get("artist").getAsString().trim() : "";
            String app = obj.has("app") && !obj.get("app").isJsonNull() ? obj.get("app").getAsString().trim() : "";
            String status = obj.has("status") && !obj.get("status").isJsonNull() ? obj.get("status").getAsString().trim() : "";
            int pos = obj.has("pos") && !obj.get("pos").isJsonNull() ? obj.get("pos").getAsInt() : 0;
            int end = obj.has("end") && !obj.get("end").isJsonNull() ? obj.get("end").getAsInt() : 0;
            boolean hasCover = obj.has("hasCover") && obj.get("hasCover").getAsBoolean();
            if (!title.isEmpty()) {
                this.mediaHasSession = true;
                this.mediaTitle = title.length() > 22 ? title.substring(0, 21) + "..." : title;
                String cleanApp = app.contains("Spotify") ? "Spotify" : (app.isEmpty() ? "Media" : app);
                String sub = artist.isEmpty() ? cleanApp : (artist + " · " + cleanApp);
                this.mediaSub = sub.length() > 26 ? sub.substring(0, 25) + "..." : sub;
                this.ambientPlaying = "Playing".equalsIgnoreCase(status);
                this.mediaPosSec = Math.max(0, pos);
                this.mediaEndSec = Math.max(0, end);

                String key = title + "|" + artist;
                if (hasCover && !key.equals(this.mediaLastKey) && this.client != null) {
                    this.mediaLastKey = key;
                    String appData = System.getenv("APPDATA");
                    if (appData != null) {
                        java.nio.file.Path coverFile = java.nio.file.Path.of(appData, "CoconutClient", "now_playing_cover.png");
                        this.client.execute(() -> {
                            LiquidGlassUi.CoverVisual vis = LiquidGlassUi.loadCoverFromFile(coverFile, 32, 8);
                            if (vis != null) this.mediaCover = vis;
                        });
                    }
                }
            } else {
                this.mediaHasSession = false;
                this.mediaCover = null;
            }
        } catch (Throwable ignored) {}
    }

    private void toggleSystemMediaPlayPause() {
        try {
            new ProcessBuilder(
                "powershell.exe", "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command",
                "$w = New-Object -ComObject WScript.Shell; $w.SendKeys([char]179)"
            ).start();
        } catch (Throwable ignored) {}
    }

    private Layout computeLayout() {
        int barH = 32;
        int leftW = Math.min(204, Math.max(158, (int) (this.width * 0.36)));
        int qpW = Math.min(218, Math.max(174, (int) (this.width * 0.38)));
        int qpH = 144;
        int qpX = this.width - qpW - 14;
        int qpY = this.height - qpH - 18;
        return new Layout(barH, leftW, qpW, qpH, qpX, qpY);
    }

    private record Layout(int barH, int leftW, int qpW, int qpH, int qpX, int qpY) {}

    @Override
    public void renderBackground(DrawContext context, int mouseX, int mouseY, float delta) {
        if (!CoconutLobbyScene.isReady()) {
            super.renderBackground(context, mouseX, mouseY, delta);
        }
    }

    @Override
    public void render(DrawContext context, int mouseX, int mouseY, float delta) {
        long nowNs = System.nanoTime();
        double dt = Math.min((nowNs - lastFrameNs) / 1_000_000_000.0, 0.05);
        lastFrameNs = nowNs;

        Layout L = computeLayout();

        CoconutLobbyScene.ensureActive();
        if (this.width > 0 && this.height > 0) {
            if (!CoconutLobbyScene.isAvatarDragging()) {
                float nx = ((float) mouseX / this.width) * 2.0f - 1.0f;
                float ny = ((float) mouseY / this.height) * 2.0f - 1.0f;
                CoconutLobbyScene.setCursorOffset(nx, ny);
            }
            CoconutLobbyScene.setAvatarHovered(CoconutLobbyScene.isPointOnAvatar(mouseX, mouseY, this.width, this.height));
        }

        // ── Background: Real 3D Lobby World (Winterdorf etc.) or Panorama Fallback ───
        if (!CoconutLobbyScene.isReady()) {
            if (this.client != null) {
                this.client.gameRenderer.getRotatingPanoramaRenderer().render(context, this.width, this.height, false);
            } else {
                this.renderPanoramaBackground(context, delta);
            }
        }
        context.fillGradient(0, 0, this.width, this.height, 0x080C1218, 0x1E0C1218);

        // MenuBackgroundPass radial glow spots (from Polyfrost/OneClient)
        int glowR1 = (int) (this.width * 0.36f);
        int glowR2 = (int) (this.width * 0.28f);
        LiquidGlassUi.drawGlowOrb(context, "oc-g1", (int) (this.width * 0.177f), (int) (this.height * -0.080f), glowR1, new Color(255, 255, 255, 16));
        LiquidGlassUi.drawGlowOrb(context, "oc-g2", (int) (this.width * -0.117f), (int) (this.height * 1.023f), glowR1, new Color(255, 255, 255, 14));
        LiquidGlassUi.drawGlowOrb(context, "oc-g3", (int) (this.width * 1.024f), (int) (this.height * 0.190f), glowR2, new Color(255, 255, 255, 12));
        LiquidGlassUi.drawGlowOrb(context, "oc-g4", (int) (this.width * 0.699f), (int) (this.height * 1.119f), glowR2, new Color(255, 255, 255, 12));

        glowX.target = mouseX;
        glowY.target = mouseY;
        glowX.step(dt);
        glowY.step(dt);
        LiquidGlassUi.drawGlowOrb(context, "cursor-spot", (int) glowX.x, (int) glowY.x, 125, new Color(255, 255, 255, 18));

        if (!motesInit) {
            motesInit = true;
            for (int i = 0; i < motes.length; i++) {
                motes[i][0] = ((i * 73) % 100) / 100.0 * Math.max(400, this.width);
                motes[i][1] = ((i * 41) % 100) / 100.0 * Math.max(250, this.height);
                motes[i][2] = 6 + (i % 5) * 3.0;
                motes[i][3] = 8 + (i % 4) * 4.0;
            }
        }
        for (double[] m : motes) {
            m[0] += m[2] * dt * 0.4;
            m[1] -= m[3] * dt * 0.5;
            if (m[0] > this.width + 12) m[0] = -12;
            if (m[1] < -12) m[1] = this.height + 12;
            double dx = m[0] - mouseX;
            double dy = m[1] - mouseY;
            double dist = Math.hypot(dx, dy);
            if (dist > 1 && dist < 85) {
                double push = (85 - dist) * 0.6 * dt;
                m[0] += (dx / dist) * push;
                m[1] += (dy / dist) * push;
            }
            int size = dist < 85 ? 9 : 6;
            LiquidGlassUi.drawGlowOrb(context, "mote", (int) m[0], (int) m[1], size, new Color(210, 232, 255, dist < 85 ? 105 : 48));
        }

        if (System.currentTimeMillis() - rippleAtMs < 650) {
            rippleRadius.step(dt);
            LiquidGlassUi.drawGlowOrb(
                    context, "ripple", (int) rippleX, (int) rippleY,
                    Math.max(8, (int) rippleRadius.x), new Color(180, 220, 255, 42)
            );
        }

        String user = this.client != null && this.client.getSession() != null
                ? this.client.getSession().getUsername()
                : "Steve";

        // ── 1. Top Slim Navigation Bar (Apple Tab Pill + Seamless Fade) ──────────────
        context.fillGradient(0, 0, this.width, 48, 0xB806080F, 0x0006080F);
        context.fillGradient(0, this.height - 36, this.width, this.height, 0x0006080F, 0x9006080F);

        context.drawTexture(RenderPipelines.GUI_TEXTURED, LOGO_TEX, 14, 10, 0.0F, 0.0F, 16, 16, 16, 16);
        LiquidGlassUi.drawTextTex(context, "COCONUT", 36, 11, 10, Font.BOLD, Color.WHITE, false);

        // Apple Tab Pill (DesignBookmark 2-spring stretchy pill)
        String[] navLabels = {"Play", "Mods", "HUD", "Optionen"};
        int tabW = 58;
        int tabPad = 3;
        int navTotalW = navLabels.length * tabW + tabPad * 2;
        int navX0 = (this.width - navTotalW) / 2;
        int navY0 = 5;
        int navH = 26;

        LiquidGlassUi.drawRoundedPanel(
                context, "apple-tab-track", navX0, navY0, navTotalW, navH, navH,
                new Color(24, 28, 40, 190), new Color(18, 22, 34, 205), new Color(255, 255, 255, 0)
        );

        int hoveredTab = 0;
        for (int i = 0; i < navLabels.length; i++) {
            int tx = navX0 + tabPad + i * tabW;
            if (hit(mouseX, mouseY, tx, navY0, tabW, navH)) {
                hoveredTab = i;
                break;
            }
        }
        if (!tabPillInit) {
            tabPillInit = true;
            currentTabTarget = 0;
            tabPillA.x = tabPillA.target = navX0 + tabPad;
            tabPillB.x = tabPillB.target = navX0 + tabPad + tabW;
        } else if (hoveredTab != currentTabTarget) {
            int dir = hoveredTab > currentTabTarget ? 1 : -1;
            currentTabTarget = hoveredTab;
            tabPillA.target = navX0 + tabPad + hoveredTab * tabW;
            tabPillB.target = tabPillA.target + tabW;
            if (dir > 0) {
                tabPillB.tune(620, 40);
                tabPillA.tune(170, 19);
            } else {
                tabPillA.tune(620, 40);
                tabPillB.tune(170, 19);
            }
        }
        tabPillA.step(dt);
        tabPillB.step(dt);

        int pillX = (int) Math.round(tabPillA.x);
        int pillW = Math.max(16, (int) Math.round(tabPillB.x - tabPillA.x));
        LiquidGlassUi.drawRoundedPanel(
                context, "apple-tab-pill", pillX, navY0 + tabPad, pillW, navH - tabPad * 2, navH - tabPad * 2,
                new Color(255, 255, 255, 250), new Color(242, 245, 250, 250), new Color(255, 255, 255, 0)
        );

        for (int i = 0; i < navLabels.length; i++) {
            int tx = navX0 + tabPad + i * tabW;
            boolean selected = i == hoveredTab;
            Color col = selected ? new Color(10, 12, 18) : new Color(165, 174, 190);
            LiquidGlassUi.drawTextTex(context, navLabels[i], tx + tabW / 2, navY0 + 7, 9, selected ? Font.BOLD : Font.PLAIN, col, true);
        }

        // Right Utility Area: Scene Link + Dynamic Username + Real Player Head + Quit
        SkinTextures playerSkin = CoconutLobbyScene.getAvatarSkin();
        int quitX = this.width - 24;
        LiquidGlassUi.drawTextTex(
                context, "×", quitX + 6, 8, 12, Font.BOLD,
                hit(mouseX, mouseY, quitX, 4, 18, 24) ? Color.WHITE : new Color(170, 180, 196), true
        );
        int headX = quitX - 24;
        if (playerSkin != null) {
            PlayerSkinDrawer.draw(context, playerSkin, headX, 8, 16);
        } else {
            context.drawTexture(RenderPipelines.GUI_TEXTURED, LOGO_TEX, headX, 8, 0.0F, 0.0F, 16, 16, 16, 16);
        }
        int nameW = LiquidGlassUi.measureTextWidth(user, 9, Font.BOLD);
        int nameX = headX - nameW - 6;
        LiquidGlassUi.drawTextTex(context, user, nameX, 10, 9, Font.BOLD, Color.WHITE, false);

        String sceneLabel = CoconutLobbyScene.SCENES.stream()
                .filter(s -> s.id().equals(CoconutLobbyScene.getCurrentSceneId()))
                .map(CoconutLobbyScene.SceneOption::label)
                .findFirst()
                .orElse("Winterdorf");
        int scenePillW = 74;
        int scenePillX = nameX - scenePillW - 12;
        boolean sceneHover = hit(mouseX, mouseY, scenePillX, 6, scenePillW, 20);
        LiquidGlassUi.drawTextTex(
                context, sceneLabel, scenePillX + scenePillW / 2, 10, 9, Font.PLAIN,
                sceneHover ? Color.WHITE : new Color(185, 196, 214), true
        );

        // ── 2. Center 3D Player Fallback (when 3D lobby scene isn't ready yet) ───────────
        if (!CoconutLobbyScene.isReady()) {
            int playerCx = (int) (this.width * 0.54);
            int playerCy = (int) (this.height * 0.62);
            int boxHalfW = 70;
            int boxTop = Math.max(L.barH + 24, playerCy - 90);
            int boxBottom = Math.min(this.height - 24, playerCy + 64);
            int size = Math.max(28, Math.min(48, (int) (this.height * 0.16)));

            float lookX = (float) Math.atan((playerCx - mouseX) / 60.0);
            float lookY = (float) Math.atan((playerCy - 35 - mouseY) / 60.0);

            PlayerEntityRenderState pState = new PlayerEntityRenderState();
            pState.entityType = EntityType.PLAYER;
            UUID uuid = this.client != null && this.client.getSession() != null
                    ? this.client.getSession().getUuidOrNull()
                    : null;
            pState.skinTextures = uuid != null ? DefaultSkinHelper.getSkinTextures(uuid) : DefaultSkinHelper.getSteve();
            pState.width = 0.6F;
            pState.height = 1.8F;
            pState.standingEyeHeight = 1.62F;
            pState.baseScale = 1.0F;
            pState.ageScale = 1.0F;
            pState.hatVisible = true;
            pState.jacketVisible = true;
            pState.leftSleeveVisible = true;
            pState.rightSleeveVisible = true;
            pState.leftPantsLegVisible = true;
            pState.rightPantsLegVisible = true;
            pState.bodyYaw = 180.0F + lookX * 20.0F;
            pState.relativeHeadYaw = lookX * 32.0F;
            pState.pitch = -lookY * 20.0F;
            pState.age = (float) ((System.currentTimeMillis() % 100000L) / 50.0);
            pState.light = LightmapTextureManager.MAX_LIGHT_COORDINATE;

            Quaternionf bodyRot = new Quaternionf().rotateZ((float) Math.PI);
            Quaternionf camRot = new Quaternionf().rotateX(lookY * 0.15F);
            bodyRot.mul(camRot);

            context.addEntity(
                    pState,
                    (float) size,
                    new Vector3f(0.0F, pState.height / 2.0F, 0.0F),
                    bodyRot,
                    camRot,
                    playerCx - boxHalfW,
                    boxTop,
                    playerCx + boxHalfW,
                    boxBottom
            );
        }

        // ── 3. Top-Left Tip Card (clean borderless frosted glass) ───────────────────────
        if (showTipCard) {
            int tipX = 14;
            int tipY = L.barH + 10;
            int tipH = 72;
            LiquidGlassUi.drawRoundedPanel(
                    context, "tip-card", tipX, tipY, L.leftW, tipH, 12,
                    new Color(14, 18, 30, 165), new Color(10, 14, 24, 182), new Color(255, 255, 255, 0)
            );
            LiquidGlassUi.drawTextTex(context, "Coconut Client", tipX + 12, tipY + 9, 10, Font.BOLD, Color.WHITE, false);
            LiquidGlassUi.drawTextTex(
                    context, "×", tipX + L.leftW - 14, tipY + 7, 11, Font.BOLD,
                    hit(mouseX, mouseY, tipX + L.leftW - 22, tipY + 4, 18, 18) ? Color.WHITE : new Color(148, 163, 184), true
            );
            LiquidGlassUi.drawTextTex(context, "Right-Shift öffnet das Mod-Menü.", tipX + 12, tipY + 25, 9, Font.PLAIN, new Color(165, 178, 198), false);

            int bW = (L.leftW - 28) / 2;
            LiquidGlassUi.drawPillButton(context, "Mods", tipX + 12, tipY + 44, bW, 20, false, hit(mouseX, mouseY, tipX + 12, tipY + 44, bW, 20));
            LiquidGlassUi.drawPillButton(context, "HUD", tipX + 16 + bW, tipY + 44, bW, 20, false, hit(mouseX, mouseY, tipX + 16 + bW, tipY + 44, bW, 20));
        }

        // ── 4. Bottom-Left Stack (Media Pill + Hint + Account Bar) ──────────────────────
        int blX = 14;
        int accBarY = this.height - 54;

        // Mini Live Media / Spotify / Twitch Activity Widget (Cover-Tinted!)
        pollNowPlaying();
        int mediaH = mediaHasSession && mediaEndSec > 0 ? 54 : 38;
        int mediaY = accBarY - 26 - mediaH;
        Color mediaAccent = (mediaHasSession && mediaCover != null) ? mediaCover.accent() : new Color(56, 88, 238);
        Color mediaTop = mediaHasSession
                ? new Color(mediaAccent.getRed(), mediaAccent.getGreen(), mediaAccent.getBlue(), 88)
                : new Color(14, 18, 30, 165);
        Color mediaBot = mediaHasSession
                ? new Color(Math.max(10, mediaAccent.getRed() / 5), Math.max(12, mediaAccent.getGreen() / 5), Math.max(20, mediaAccent.getBlue() / 5), 205)
                : new Color(10, 14, 24, 182);
        LiquidGlassUi.drawRoundedPanel(
                context, "bl-media-" + mediaH + "-" + mediaTop.getRGB(), blX, mediaY, L.leftW, mediaH, 12,
                mediaTop, mediaBot, new Color(255, 255, 255, 0)
        );
        Identifier coverTex = (mediaHasSession && mediaCover != null) ? mediaCover.texId() : LOGO_TEX;
        int coverSize = mediaH > 40 ? 28 : 24;
        context.drawTexture(RenderPipelines.GUI_TEXTURED, coverTex, blX + 8, mediaY + 7, 0.0F, 0.0F, coverSize, coverSize, coverSize, coverSize);
        int textX = blX + 14 + coverSize;
        String displayTitle = mediaHasSession ? mediaTitle : "Coconut Ambient";
        String displaySub = mediaHasSession ? mediaSub : (ambientPlaying ? "Läuft · Lo-Fi" : "Nichts aktiv · Klick");
        LiquidGlassUi.drawTextTex(context, displayTitle, textX, mediaY + 7, 9, Font.BOLD, Color.WHITE, false);
        LiquidGlassUi.drawTextTex(context, displaySub, textX, mediaY + 19, 8, Font.PLAIN, new Color(195, 204, 220), false);
        LiquidGlassUi.drawColoredPlayPauseButton(
                context, blX + L.leftW - 28, mediaY + 9, 20,
                ambientPlaying, hit(mouseX, mouseY, blX + L.leftW - 28, mediaY + 9, 20, 20), mediaAccent
        );
        if (mediaHasSession && mediaEndSec > 0) {
            int barY = mediaY + 42;
            String posStr = String.format("%d:%02d", mediaPosSec / 60, mediaPosSec % 60);
            String endStr = String.format("%d:%02d", mediaEndSec / 60, mediaEndSec % 60);
            LiquidGlassUi.drawTextTex(context, posStr, blX + 10, barY - 3, 7, Font.PLAIN, new Color(190, 200, 215), false);
            LiquidGlassUi.drawTextTex(context, endStr, blX + L.leftW - 28, barY - 3, 7, Font.PLAIN, new Color(190, 200, 215), false);
            int trackX = blX + 32;
            int trackW = L.leftW - 66;
            context.fill(trackX, barY, trackX + trackW, barY + 2, 0x38FFFFFF);
            float frac = Math.min(1f, Math.max(0f, (float) mediaPosSec / Math.max(1, mediaEndSec)));
            int fillW = Math.max(2, (int) (trackW * frac));
            int accentArgb = (0xFF << 24) | (mediaAccent.getRed() << 16) | (mediaAccent.getGreen() << 8) | mediaAccent.getBlue();
            context.fill(trackX, barY, trackX + fillW, barY + 2, accentArgb);
        }

        // Slim Hint Pill
        int hintY = accBarY - 22;
        LiquidGlassUi.drawRoundedPanel(
                context, "bl-hint", blX, hintY, L.leftW, 18, 9,
                new Color(14, 18, 30, 155), new Color(10, 14, 24, 172), new Color(255, 255, 255, 0)
        );
        LiquidGlassUi.drawTextTex(context, "Drücke Right-Shift für Mods", blX + 10, hintY + 4, 8, Font.PLAIN, new Color(165, 178, 198), false);

        // Account Bar
        LiquidGlassUi.drawRoundedPanel(
                context, "bl-acc", blX, accBarY, L.leftW, 34, 12,
                new Color(14, 18, 30, 168), new Color(10, 14, 24, 186), new Color(255, 255, 255, 0)
        );
        if (playerSkin != null) {
            PlayerSkinDrawer.draw(context, playerSkin, blX + 8, accBarY + 6, 22);
        } else {
            context.drawTexture(RenderPipelines.GUI_TEXTURED, LOGO_TEX, blX + 8, accBarY + 6, 0.0F, 0.0F, 22, 22, 22, 22);
        }
        LiquidGlassUi.drawTextTex(context, user, blX + 36, accBarY + 11, 9, Font.BOLD, Color.WHITE, false);

        LiquidGlassUi.drawTextTex(
                context,
                "COCONUT CLIENT · Fabric 1.21.11",
                14,
                this.height - 14,
                9,
                Font.PLAIN,
                new Color(148, 163, 184),
                false
        );

        // ── 4b. Featured Server Card (cavefight.de) above Quick-Play ──────────────────
        int featY = L.qpY - 46;
        Color featAccent = featuredServer.visual != null ? featuredServer.visual.accent() : new Color(225, 65, 95);
        Color featTop = new Color(featAccent.getRed(), featAccent.getGreen(), featAccent.getBlue(), 96);
        Color featBot = new Color(Math.max(10, featAccent.getRed() / 6), Math.max(12, featAccent.getGreen() / 6), Math.max(22, featAccent.getBlue() / 6), 210);
        LiquidGlassUi.drawRoundedPanel(
                context, "feat-srv-" + featTop.getRGB(), L.qpX, featY, L.qpW, 40, 12,
                featTop, featBot, new Color(255, 255, 255, 0)
        );
        Identifier featTex = featuredServer.visual != null ? featuredServer.visual.texId() : LOGO_TEX;
        context.drawTexture(RenderPipelines.GUI_TEXTURED, featTex, L.qpX + 8, featY + 7, 0.0F, 0.0F, 26, 26, 26, 26);
        LiquidGlassUi.drawTextTex(context, "FEATURED SERVER", L.qpX + 41, featY + 6, 7, Font.BOLD, new Color(214, 222, 235), false);
        LiquidGlassUi.drawTextTex(context, "cavefight.de", L.qpX + 41, featY + 17, 10, Font.BOLD, Color.WHITE, false);
        boolean featHover = hit(mouseX, mouseY, L.qpX, featY, L.qpW, 40);
        LiquidGlassUi.drawPillButton(context, "Join", L.qpX + L.qpW - 52, featY + 10, 44, 20, true, featHover);

        // ── 5. Bottom-Right Quick-Play Card (Server-Icon Color-Tinted!) ────────────────
        ServerVisualEntry activeSrv = serverEntries.isEmpty() ? null : serverEntries.get(Math.min(selectedServerIdx, serverEntries.size() - 1));
        Color srvAccent = (playMultiplayer && activeSrv != null && activeSrv.visual != null)
                ? activeSrv.visual.accent()
                : new Color(28, 34, 48);
        Color qpTop = playMultiplayer
                ? new Color(srvAccent.getRed(), srvAccent.getGreen(), srvAccent.getBlue(), 92)
                : new Color(14, 18, 30, 178);
        Color qpBot = new Color(Math.max(10, srvAccent.getRed() / 6), Math.max(12, srvAccent.getGreen() / 6), Math.max(22, srvAccent.getBlue() / 6), 208);

        LiquidGlassUi.drawRoundedPanel(
                context, "qp-card-" + qpTop.getRGB(), L.qpX, L.qpY, L.qpW, L.qpH, 14,
                qpTop, qpBot, new Color(255, 255, 255, 0)
        );

        int segW = (L.qpW - 22) / 2;
        LiquidGlassUi.drawSegmentedControl(
                context, "Singleplayer", "Multiplayer", playMultiplayer,
                L.qpX + 9, L.qpY + 9, L.qpW - 18, 20,
                hit(mouseX, mouseY, L.qpX + 9, L.qpY + 9, segW, 20),
                hit(mouseX, mouseY, L.qpX + 13 + segW, L.qpY + 9, segW, 20)
        );

        // Server / World Target Row (real server icon!)
        Identifier srvTex = (playMultiplayer && activeSrv != null && activeSrv.visual != null)
                ? activeSrv.visual.texId()
                : LOGO_TEX;
        context.drawTexture(RenderPipelines.GUI_TEXTURED, srvTex, L.qpX + 14, L.qpY + 40, 0.0F, 0.0F, 32, 32, 32, 32);
        String targetTitle = playMultiplayer ? (activeSrv != null ? activeSrv.address : SERVERS[0]) : "Einzelspieler";
        String targetSub = playMultiplayer ? "1.21.11 · Bereit" : "Welten laden / neu";
        LiquidGlassUi.drawTextTex(context, targetTitle, L.qpX + 54, L.qpY + 42, 10, Font.BOLD, Color.WHITE, false);
        LiquidGlassUi.drawTextTex(context, targetSub, L.qpX + 54, L.qpY + 56, 8, Font.PLAIN, new Color(185, 196, 214), false);

        // Primary Play Button
        boolean playHover = hit(mouseX, mouseY, L.qpX + 9, L.qpY + 84, L.qpW - 18, 28);
        playBtnSpring.target = playHover ? 1.03 : 1.0;
        playBtnSpring.step(dt);
        LiquidGlassUi.drawPillButtonScaled(
                context, "Play", L.qpX + 9, L.qpY + 84, L.qpW - 18, 28, true, playHover, playBtnSpring.x
        );

        // Recent + Alle N > Footer inside Card
        LiquidGlassUi.drawTextTex(context, "Recent", L.qpX + 12, L.qpY + 122, 9, Font.PLAIN, new Color(165, 178, 198), false);
        int recentCount = Math.min(3, serverEntries.size());
        for (int s = 0; s < recentCount; s++) {
            int sx = L.qpX + 50 + s * 22;
            int sy = L.qpY + 118;
            ServerVisualEntry e = serverEntries.get(s);
            if (e.visual != null) {
                if (selectedServerIdx == s) {
                    context.fill(sx - 1, sy - 1, sx + 19, sy + 19, 0x80FFFFFF);
                }
                context.drawTexture(RenderPipelines.GUI_TEXTURED, e.visual.texId(), sx, sy, 0.0F, 0.0F, 18, 18, 18, 18);
            } else {
                LiquidGlassUi.drawRoundedPanel(
                        context, "rec-" + (selectedServerIdx == s), sx, sy, 18, 18, 6,
                        new Color(255, 255, 255, selectedServerIdx == s ? 42 : 16),
                        new Color(255, 255, 255, 8),
                        new Color(255, 255, 255, selectedServerIdx == s ? 60 : 0)
                );
                String letter = e.address.isEmpty() ? "?" : e.address.substring(0, 1).toUpperCase();
                LiquidGlassUi.drawTextTex(context, letter, sx + 9, sy + 2, 9, Font.BOLD, Color.WHITE, true);
            }
        }
        int totalSrv = Math.max(1, serverEntries.size());
        LiquidGlassUi.drawPillButton(
                context, "Alle " + totalSrv + " >", L.qpX + L.qpW - 58, L.qpY + 118, 49, 18,
                false, hit(mouseX, mouseY, L.qpX + L.qpW - 58, L.qpY + 118, 49, 18)
        );
    }

    @Override
    public boolean mouseClicked(Click click, boolean doubled) {
        if (click.button() != 0 || this.client == null) return super.mouseClicked(click, doubled);
        double mouseX = click.x();
        double mouseY = click.y();
        Layout L = computeLayout();

        // Top Bar clicks (Apple Tab Pill bounds)
        int tabW = 58;
        int tabPad = 3;
        int navTotalW = 4 * tabW + tabPad * 2;
        int navX0 = (this.width - navTotalW) / 2;
        for (int i = 0; i < 4; i++) {
            int tx = navX0 + tabPad + i * tabW;
            if (hit(mouseX, mouseY, tx, 5, tabW, 26)) {
                clickSound();
                if (i == 0) this.client.setScreen(playMultiplayer ? new MultiplayerScreen(this) : new SelectWorldScreen(this));
                else if (i == 1) this.client.setScreen(new CoconutClickGuiScreen());
                else if (i == 2) this.client.setScreen(new CoconutHudEditorScreen(this));
                else if (i == 3) this.client.setScreen(new OptionsScreen(this, this.client.options));
                return true;
            }
        }

        int quitX = this.width - 24;
        if (hit(mouseX, mouseY, quitX, 4, 18, 24)) {
            clickSound();
            this.client.scheduleStop();
            return true;
        }
        String clickUser = this.client.getSession() != null ? this.client.getSession().getUsername() : "Steve";
        int headX = quitX - 24;
        int nameW = LiquidGlassUi.measureTextWidth(clickUser, 9, Font.BOLD);
        int nameX = headX - nameW - 6;
        int scenePillW = 74;
        int scenePillX = nameX - scenePillW - 12;
        if (hit(mouseX, mouseY, scenePillX, 6, scenePillW, 20)) {
            clickSound();
            int curIdx = 0;
            for (int i = 0; i < CoconutLobbyScene.SCENES.size(); i++) {
                if (CoconutLobbyScene.SCENES.get(i).id().equals(CoconutLobbyScene.getCurrentSceneId())) {
                    curIdx = i;
                    break;
                }
            }
            String nextId = CoconutLobbyScene.SCENES.get((curIdx + 1) % CoconutLobbyScene.SCENES.size()).id();
            CoconutLobbyScene.switchScene(nextId);
            return true;
        }

        // Top-Left Tip Card
        if (showTipCard) {
            int tipX = 14;
            int tipY = L.barH + 10;
            int bW = (L.leftW - 28) / 2;
            if (hit(mouseX, mouseY, tipX + L.leftW - 22, tipY + 4, 18, 18)) {
                clickSound();
                showTipCard = false;
                return true;
            }
            if (hit(mouseX, mouseY, tipX + 12, tipY + 44, bW, 20)) {
                clickSound();
                this.client.setScreen(new CoconutClickGuiScreen());
                return true;
            }
            if (hit(mouseX, mouseY, tipX + 16 + bW, tipY + 44, bW, 20)) {
                clickSound();
                this.client.setScreen(new CoconutHudEditorScreen(this));
                return true;
            }
        }

        // Bottom-Left Ambient / Live Media play/pause
        int accBarY = this.height - 54;
        int mediaH = mediaHasSession && mediaEndSec > 0 ? 54 : 38;
        int mediaY = accBarY - 26 - mediaH;
        if (hit(mouseX, mouseY, 14 + L.leftW - 28, mediaY + 9, 20, 20)) {
            clickSound();
            ambientPlaying = !ambientPlaying;
            toggleSystemMediaPlayPause();
            return true;
        }

        // Featured Server Card click -> connect directly to cavefight.de
        int featY = L.qpY - 46;
        if (hit(mouseX, mouseY, L.qpX, featY, L.qpW, 40)) {
            clickSound();
            ConnectScreen.connect(
                    this,
                    this.client,
                    ServerAddress.parse("cavefight.de"),
                    new ServerInfo("cavefight.de", "cavefight.de", ServerInfo.ServerType.OTHER),
                    false,
                    null
            );
            return true;
        }

        // Bottom-Right Quick-Play Card
        int segW = (L.qpW - 22) / 2;
        if (hit(mouseX, mouseY, L.qpX + 9, L.qpY + 9, segW, 19)) {
            clickSound();
            playMultiplayer = false;
            return true;
        }
        if (hit(mouseX, mouseY, L.qpX + 13 + segW, L.qpY + 9, segW, 19)) {
            clickSound();
            playMultiplayer = true;
            return true;
        }
        if (hit(mouseX, mouseY, L.qpX + 9, L.qpY + 84, L.qpW - 18, 28)
                || hit(mouseX, mouseY, L.qpX + L.qpW - 58, L.qpY + 118, 49, 18)) {
            clickSound();
            this.client.setScreen(playMultiplayer ? new MultiplayerScreen(this) : new SelectWorldScreen(this));
            return true;
        }
        int recentCount = Math.min(3, serverEntries.size());
        for (int s = 0; s < recentCount; s++) {
            int sx = L.qpX + 50 + s * 22;
            int sy = L.qpY + 118;
            if (hit(mouseX, mouseY, sx, sy, 18, 18)) {
                clickSound();
                selectedServerIdx = s;
                playMultiplayer = true;
                return true;
            }
        }

        // Interactive 3D Village Treasure click
        int playerCx = (int) (this.width * 0.54);
        int playerCy = (int) (this.height * 0.62);
        if (hit(mouseX, mouseY, playerCx + 44, playerCy - 18, 104, 18)) {
            clickSound();
            rewardClaimed = !rewardClaimed;
            return true;
        }

        // Interactive 3D Avatar click & hold -> rotate in place
        if (CoconutLobbyScene.isPointOnAvatar(mouseX, mouseY, this.width, this.height)) {
            CoconutLobbyScene.setAvatarDragging(true);
            return true;
        }

        rippleX = mouseX;
        rippleY = mouseY;
        rippleRadius.x = 6;
        rippleRadius.v = 0;
        rippleRadius.target = 90;
        rippleAtMs = System.currentTimeMillis();

        return super.mouseClicked(click, doubled);
    }

    @Override
    public boolean mouseDragged(Click click, double offsetX, double offsetY) {
        if (click.button() == 0 && CoconutLobbyScene.isAvatarDragging()) {
            CoconutLobbyScene.addAvatarDragYaw((float) (offsetX * 1.15));
            return true;
        }
        return super.mouseDragged(click, offsetX, offsetY);
    }

    @Override
    public boolean mouseReleased(Click click) {
        if (click.button() == 0 && CoconutLobbyScene.isAvatarDragging()) {
            CoconutLobbyScene.setAvatarDragging(false);
            return true;
        }
        return super.mouseReleased(click);
    }

    private boolean hit(double mx, double my, int x, int y, int w, int h) {
        return mx >= x && mx <= x + w && my >= y && my <= y + h;
    }

    private void clickSound() {
        if (this.client != null) {
            this.client.getSoundManager().play(PositionedSoundInstance.ui(SoundEvents.UI_BUTTON_CLICK, 1.0F));
        }
    }

    @Override
    public boolean shouldCloseOnEsc() {
        return false;
    }
}
