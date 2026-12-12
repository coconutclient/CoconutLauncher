package dev.coconut.client.hud;

import dev.coconut.api.hud.HudElement;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;

public class DirectionHudElement extends HudElement {
    private static final String[] DIRS = {"S", "SW", "W", "NW", "N", "NE", "E", "SE"};

    public DirectionHudElement() {
        super("direction", "Direction HUD", 10, 174);
    }

    @Override
    public void render(DrawContext context) {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player == null) return;

        float yaw = ((mc.player.getYaw() % 360.0F) + 360.0F) % 360.0F;
        int idx = Math.round(yaw / 45.0F) % 8;
        String text = String.format("%s · %.0f°", DIRS[idx], yaw);

        int w = mc.textRenderer.getWidth(text);
        int x1 = getX() - 6;
        int y1 = getY() - 4;
        int x2 = getX() + w + 6;
        int y2 = getY() + 12;

        context.fill(x1, y1, x2, y2, 0x820B0E14);
        context.fill(x1, y1, x2, y1 + 1, 0x38FFFFFF);
        context.fill(x1, y2 - 1, x2, y2, 0x1AFFFFFF);
        context.drawTextWithShadow(mc.textRenderer, text, getX(), getY(), 0xFFF8FAFC);
    }
}
