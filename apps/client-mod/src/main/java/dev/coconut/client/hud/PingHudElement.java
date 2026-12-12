package dev.coconut.client.hud;

import dev.coconut.api.hud.HudElement;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.network.PlayerListEntry;

public class PingHudElement extends HudElement {
    public PingHudElement() {
        super("ping", "Ping Counter", 10, 196);
    }

    @Override
    public void render(DrawContext context) {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player == null || mc.getNetworkHandler() == null) return;

        PlayerListEntry entry = mc.getNetworkHandler().getPlayerListEntry(mc.player.getUuid());
        int ping = entry != null ? entry.getLatency() : 0;
        String text = mc.isInSingleplayer() ? "Singleplayer" : (ping + " ms");

        int w = mc.textRenderer.getWidth(text);
        int x1 = getX() - 6;
        int y1 = getY() - 4;
        int x2 = getX() + w + 6;
        int y2 = getY() + 12;

        context.fill(x1, y1, x2, y2, 0x820B0E14);
        context.fill(x1, y1, x2, y1 + 1, 0x38FFFFFF);
        context.fill(x1, y2 - 1, x2, y2, 0x1AFFFFFF);
        context.drawTextWithShadow(mc.textRenderer, text, getX(), getY(), 0xFF34D399);
    }
}
