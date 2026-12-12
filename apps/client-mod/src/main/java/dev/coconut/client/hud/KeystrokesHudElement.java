package dev.coconut.client.hud;

import dev.coconut.api.hud.HudElement;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.option.KeyBinding;

public class KeystrokesHudElement extends HudElement {
    public KeystrokesHudElement() {
        super("keystrokes", "Keystrokes", 10, 56);
    }

    @Override
    public void render(DrawContext context) {
        MinecraftClient mc = MinecraftClient.getInstance();
        GameOptions opts = mc.options;
        int x = getX();
        int y = getY();
        int k = 20;
        int g = 2;

        drawKey(context, mc, "W", opts.forwardKey, x + k + g, y, k, k);
        drawKey(context, mc, "A", opts.leftKey, x, y + k + g, k, k);
        drawKey(context, mc, "S", opts.backKey, x + k + g, y + k + g, k, k);
        drawKey(context, mc, "D", opts.rightKey, x + (k + g) * 2, y + k + g, k, k);

        int fullW = k * 3 + g * 2;
        int halfW = (fullW - g) / 2;
        drawKey(context, mc, "LMB", opts.attackKey, x, y + (k + g) * 2, halfW, 16);
        drawKey(context, mc, "RMB", opts.useKey, x + halfW + g, y + (k + g) * 2, halfW, 16);
        drawKey(context, mc, "---", opts.jumpKey, x, y + (k + g) * 2 + 16 + g, fullW, 14);
    }

    private void drawKey(DrawContext ctx, MinecraftClient mc, String label, KeyBinding key, int x, int y, int w, int h) {
        boolean pressed = key.isPressed();
        int bg = pressed ? 0xDDFFFFFF : 0x820B0E14;
        int rim = pressed ? 0xFFFFFFFF : 0x36FFFFFF;
        int fg = pressed ? 0xFF090C12 : 0xFFFFFFFF;

        ctx.fill(x, y, x + w, y + h, bg);
        ctx.fill(x, y, x + w, y + 1, rim);
        ctx.fill(x, y + h - 1, x + w, y + h, 0x1AFFFFFF);

        int tx = x + (w - mc.textRenderer.getWidth(label)) / 2;
        int ty = y + (h - 8) / 2;
        if (pressed) {
            ctx.drawText(mc.textRenderer, label, tx, ty, fg, false);
        } else {
            ctx.drawTextWithShadow(mc.textRenderer, label, tx, ty, fg);
        }
    }
}
