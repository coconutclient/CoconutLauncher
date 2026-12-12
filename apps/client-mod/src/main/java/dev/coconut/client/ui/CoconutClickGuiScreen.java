package dev.coconut.client.ui;

import dev.coconut.api.CoconutApi;
import dev.coconut.api.hud.HudElement;
import dev.coconut.api.module.CoconutModule;
import net.minecraft.client.gui.Click;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.input.CharInput;
import net.minecraft.client.input.KeyInput;
import net.minecraft.client.sound.PositionedSoundInstance;
import net.minecraft.sound.SoundEvents;
import net.minecraft.text.Text;

import java.awt.Color;
import java.awt.Font;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class CoconutClickGuiScreen extends Screen {
    private static final int PANEL_W = 480;
    private static final int PANEL_H = 292;
    private static final int SIDEBAR_W = 100;

    private String selectedTab = "MODS";
    private String searchQuery = "";
    private boolean searchFocused = false;

    public CoconutClickGuiScreen() {
        super(Text.literal("Coconut Client Menu"));
    }

    @Override
    public void render(DrawContext context, int mouseX, int mouseY, float delta) {
        context.fill(0, 0, this.width, this.height, 0x8005070C);

        int px = (this.width - PANEL_W) / 2;
        int py = (this.height - PANEL_H) / 2;

        // Main Apple Liquid Glass Frame
        LiquidGlassUi.drawRoundedPanel(
                context,
                "clickgui-main",
                px,
                py,
                PANEL_W,
                PANEL_H,
                28,
                new Color(14, 18, 28, 215),
                new Color(10, 13, 20, 230),
                new Color(255, 255, 255, 58)
        );

        // Left Sidebar Card
        LiquidGlassUi.drawRoundedPanel(
                context,
                "clickgui-sidebar",
                px + 10,
                py + 10,
                SIDEBAR_W,
                PANEL_H - 20,
                20,
                new Color(255, 255, 255, 18),
                new Color(255, 255, 255, 10),
                new Color(255, 255, 255, 34)
        );

        LiquidGlassUi.drawTextTex(context, "COCONUT", px + 10 + SIDEBAR_W / 2, py + 22, 12, Font.BOLD, Color.WHITE, true);

        String[] sideTabs = {"MODS", "HUD", "PROFILES"};
        String[] sideLabels = {"Mods", "HUD", "Clean UI"};
        int sy = py + 52;
        for (int i = 0; i < sideTabs.length; i++) {
            boolean active = selectedTab.equals(sideTabs[i]);
            boolean hover = hit(mouseX, mouseY, px + 16, sy, SIDEBAR_W - 12, 24);
            if (active || hover) {
                LiquidGlassUi.drawPillButton(context, sideLabels[i], px + 16, sy, SIDEBAR_W - 12, 24, active, hover);
            } else {
                LiquidGlassUi.drawTextTex(context, sideLabels[i], px + 10 + SIDEBAR_W / 2, sy + 5, 11, Font.BOLD, new Color(180, 192, 210), true);
            }
            sy += 30;
        }

        int hudBtnY = py + PANEL_H - 42;
        LiquidGlassUi.drawPillButton(
                context,
                "HUD Editor",
                px + 16,
                hudBtnY,
                SIDEBAR_W - 12,
                22,
                false,
                hit(mouseX, mouseY, px + 16, hudBtnY, SIDEBAR_W - 12, 22)
        );

        // Header & Search Pill
        int mainX = px + SIDEBAR_W + 22;
        int mainW = PANEL_W - SIDEBAR_W - 34;
        String headerTitle = "MODS".equals(selectedTab) ? "Client Module" : ("HUD".equals(selectedTab) ? "HUD Elemente" : "Clean UI & Status");
        LiquidGlassUi.drawTextTex(context, headerTitle, mainX, py + 18, 14, Font.BOLD, Color.WHITE, false);

        int searchW = 140;
        int searchX = px + PANEL_W - searchW - 16;
        int searchY = py + 15;
        LiquidGlassUi.drawRoundedPanel(
                context,
                "search-" + searchFocused,
                searchX,
                searchY,
                searchW,
                22,
                22,
                new Color(255, 255, 255, searchFocused ? 30 : 16),
                new Color(255, 255, 255, searchFocused ? 20 : 10),
                new Color(255, 255, 255, searchFocused ? 120 : 38)
        );
        String searchDisp = searchQuery.isEmpty() ? "Suchen..." : searchQuery;
        LiquidGlassUi.drawTextTex(
                context,
                searchDisp,
                searchX + 10,
                searchY + 4,
                11,
                Font.PLAIN,
                searchQuery.isEmpty() ? new Color(130, 144, 165) : Color.WHITE,
                false
        );

        // 2-Column Smooth Rounded Glass Cards
        int gridY = py + 48;
        int colGap = 10;
        int cardW = (mainW - colGap) / 2;
        int cardH = 54;

        List<CardEntry> cards = buildCards();
        for (int idx = 0; idx < cards.size(); idx++) {
            int col = idx % 2;
            int row = idx / 2;
            int cx = mainX + col * (cardW + colGap);
            int cy = gridY + row * (cardH + 10);
            if (cy + cardH > py + PANEL_H - 22) break;

            CardEntry card = cards.get(idx);
            boolean hover = hit(mouseX, mouseY, cx, cy, cardW, cardH);

            LiquidGlassUi.drawRoundedPanel(
                    context,
                    "mod-card-" + card.enabled + "-" + hover,
                    cx,
                    cy,
                    cardW,
                    cardH,
                    12,
                    card.enabled ? new Color(46, 98, 246, hover ? 56 : 38) : new Color(255, 255, 255, hover ? 22 : 12),
                    card.enabled ? new Color(34, 80, 224, hover ? 40 : 24) : new Color(255, 255, 255, hover ? 14 : 6),
                    card.enabled ? new Color(72, 124, 255, 110) : new Color(255, 255, 255, 0)
            );

            LiquidGlassUi.drawTextTex(context, card.title, cx + 12, cy + 9, 12, Font.BOLD, Color.WHITE, false);
            String sub = card.subtitle.length() > 26 ? card.subtitle.substring(0, 25) + "…" : card.subtitle;
            LiquidGlassUi.drawTextTex(context, sub, cx + 12, cy + 28, 10, Font.PLAIN, new Color(156, 170, 190), false);

            LiquidGlassUi.drawPillButton(
                    context,
                    card.enabled ? "AN" : "AUS",
                    cx + cardW - 44,
                    cy + 8,
                    34,
                    16,
                    card.enabled,
                    false
            );
        }

        LiquidGlassUi.drawTextTex(
                context,
                "Coconut Clean UI aktiv · ESC zum Schließen",
                mainX + mainW / 2,
                py + PANEL_H - 18,
                10,
                Font.PLAIN,
                new Color(120, 134, 154),
                true
        );
    }

    private List<CardEntry> buildCards() {
        List<CardEntry> list = new ArrayList<>();
        String q = searchQuery.trim().toLowerCase(Locale.ROOT);

        if ("MODS".equals(selectedTab)) {
            for (CoconutModule mod : CoconutApi.getInstance().getModules()) {
                if (!q.isEmpty() && !mod.getName().toLowerCase(Locale.ROOT).contains(q)) continue;
                list.add(new CardEntry(mod.getName(), mod.getDescription(), mod.isEnabled(), mod::toggle));
            }
        } else if ("HUD".equals(selectedTab)) {
            for (HudElement hud : CoconutApi.getInstance().getHudElements()) {
                if (!q.isEmpty() && !hud.getName().toLowerCase(Locale.ROOT).contains(q)) continue;
                list.add(new CardEntry(hud.getName(), "Position & Sichtbarkeit", hud.isEnabled(), () -> hud.setEnabled(!hud.isEnabled())));
            }
        } else {
            list.add(new CardEntry("Coconut Clean UI", "Automatisch aktives Glass Pack", true, () -> {}));
            list.add(new CardEntry("Apple Liquid Glass", "Anti-Aliased HUD & Menüs", true, () -> {}));
        }
        return list;
    }

    @Override
    public boolean mouseClicked(Click click, boolean doubled) {
        if (click.button() != 0) return super.mouseClicked(click, doubled);
        double mouseX = click.x();
        double mouseY = click.y();

        int px = (this.width - PANEL_W) / 2;
        int py = (this.height - PANEL_H) / 2;

        int searchW = 140;
        int searchX = px + PANEL_W - searchW - 16;
        int searchY = py + 15;
        searchFocused = hit(mouseX, mouseY, searchX, searchY, searchW, 22);

        String[] sideTabs = {"MODS", "HUD", "PROFILES"};
        int sy = py + 52;
        for (String tab : sideTabs) {
            if (hit(mouseX, mouseY, px + 16, sy, SIDEBAR_W - 12, 24)) {
                playUiClick();
                selectedTab = tab;
                return true;
            }
            sy += 30;
        }

        int hudBtnY = py + PANEL_H - 42;
        if (hit(mouseX, mouseY, px + 16, hudBtnY, SIDEBAR_W - 12, 22)) {
            playUiClick();
            if (this.client != null) {
                this.client.setScreen(new CoconutHudEditorScreen(this));
            }
            return true;
        }

        int mainX = px + SIDEBAR_W + 22;
        int mainW = PANEL_W - SIDEBAR_W - 34;
        int gridY = py + 48;
        int colGap = 10;
        int cardW = (mainW - colGap) / 2;
        int cardH = 54;

        List<CardEntry> cards = buildCards();
        for (int idx = 0; idx < cards.size(); idx++) {
            int col = idx % 2;
            int row = idx / 2;
            int cx = mainX + col * (cardW + colGap);
            int cy = gridY + row * (cardH + 10);
            if (cy + cardH > py + PANEL_H - 22) break;
            if (hit(mouseX, mouseY, cx, cy, cardW, cardH)) {
                playUiClick();
                cards.get(idx).onClick.run();
                return true;
            }
        }

        return super.mouseClicked(click, doubled);
    }

    @Override
    public boolean charTyped(CharInput input) {
        if (searchFocused && input.isValidChar()) {
            searchQuery += input.asString();
            return true;
        }
        return super.charTyped(input);
    }

    @Override
    public boolean keyPressed(KeyInput input) {
        if (searchFocused && input.key() == 259 && !searchQuery.isEmpty()) {
            searchQuery = searchQuery.substring(0, searchQuery.length() - 1);
            return true;
        }
        return super.keyPressed(input);
    }

    private boolean hit(double mx, double my, int x, int y, int w, int h) {
        return mx >= x && mx <= x + w && my >= y && my <= y + h;
    }

    private void playUiClick() {
        if (this.client != null) {
            this.client.getSoundManager().play(PositionedSoundInstance.ui(SoundEvents.UI_BUTTON_CLICK, 1.0F));
        }
    }

    @Override
    public boolean shouldPause() {
        return false;
    }

    private record CardEntry(String title, String subtitle, boolean enabled, Runnable onClick) {}
}
