package dev.coconut.client.hud;

import dev.coconut.api.hud.HudElement;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;

public class CoordsHudElement extends HudElement {
    public CoordsHudElement() {
        super("coords", "Coordinates", 10, 30);
    }

    @Override
    public void render(DrawContext context) {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player == null) return;
        String text = String.format("XYZ %d · %d · %d",
                mc.player.getBlockX(), mc.player.getBlockY(), mc.player.getBlockZ());
        int w = mc.textRenderer.getWidth(text);
        int x1 = getX() - 6;
        int y1 = getY() - 4;
        int x2 = getX() + w + 6;
        int y2 = getY() + 12;

        // Smoked Apple Liquid Glass pill
        context.fill(x1, y1, x2, y2, 0x820B0E14);
        context.fill(x1, y1, x2, y1 + 1, 0x38FFFFFF);
        context.fill(x1, y2 - 1, x2, y2, 0x1AFFFFFF);
        context.drawTextWithShadow(mc.textRenderer, text, getX(), getY(), 0xFFE2E8F0);
    }
}
