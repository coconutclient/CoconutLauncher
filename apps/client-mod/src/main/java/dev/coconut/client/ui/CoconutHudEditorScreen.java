package dev.coconut.client.ui;

import dev.coconut.api.CoconutApi;
import dev.coconut.api.hud.HudElement;
import net.minecraft.client.gui.Click;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.text.Text;

public class CoconutHudEditorScreen extends Screen {
    private final Screen parent;
    private HudElement dragging;
    private int dragOffsetX;
    private int dragOffsetY;

    public CoconutHudEditorScreen(Screen parent) {
        super(Text.literal("Coconut HUD Editor"));
        this.parent = parent;
    }

    @Override
    protected void init() {
        this.addDrawableChild(ButtonWidget.builder(
                Text.literal("Fertig"),
                btn -> {
                    if (this.client != null) {
                        this.client.setScreen(this.parent);
                    }
                }
        ).dimensions(this.width / 2 - 50, this.height - 38, 100, 22).build());
    }

    @Override
    public void render(DrawContext context, int mouseX, int mouseY, float delta) {
        context.fill(0, 0, this.width, this.height, 0x5506080D);

        // Center alignment guides while dragging
        if (dragging != null) {
            context.fill(this.width / 2, 0, this.width / 2 + 1, this.height, 0x26FFFFFF);
            context.fill(0, this.height / 2, this.width, this.height / 2 + 1, 0x26FFFFFF);
        }

        // Top Liquid Glass hint bar
        int barW = 240;
        int bx = this.width / 2 - barW / 2;
        context.fill(bx, 12, bx + barW, 34, 0xA00D1017);
        context.fill(bx, 12, bx + barW, 13, 0x40FFFFFF);
        context.drawCenteredTextWithShadow(this.textRenderer, "HUD Editor · Elemente frei ziehen", this.width / 2, 19, 0xFFF8FAFC);

        for (HudElement el : CoconutApi.getInstance().getHudElements()) {
            if (!el.isEnabled()) continue;
            el.render(context);
            int x1 = el.getX() - 8;
            int y1 = el.getY() - 6;
            int x2 = el.getX() + 92;
            int y2 = el.getY() + 14;
            int border = (dragging == el) ? 0xCCFFFFFF : 0x55FFFFFF;
            context.fill(x1, y1, x2, y1 + 1, border);
            context.fill(x1, y2 - 1, x2, y2, border);
            context.fill(x1, y1, x1 + 1, y2, border);
            context.fill(x2 - 1, y1, x2, y2, border);
        }

        super.render(context, mouseX, mouseY, delta);
    }

    @Override
    public boolean mouseClicked(Click click, boolean doubled) {
        if (click.button() == 0) {
            double mouseX = click.x();
            double mouseY = click.y();
            for (HudElement el : CoconutApi.getInstance().getHudElements()) {
                if (!el.isEnabled()) continue;
                int x1 = el.getX() - 8;
                int y1 = el.getY() - 6;
                int x2 = el.getX() + 92;
                int y2 = el.getY() + 14;
                if (mouseX >= x1 && mouseX <= x2 && mouseY >= y1 && mouseY <= y2) {
                    dragging = el;
                    dragOffsetX = (int) mouseX - el.getX();
                    dragOffsetY = (int) mouseY - el.getY();
                    return true;
                }
            }
        }
        return super.mouseClicked(click, doubled);
    }

    @Override
    public boolean mouseDragged(Click click, double deltaX, double deltaY) {
        if (dragging != null && click.button() == 0) {
            int nx = Math.max(8, Math.min(this.width - 96, (int) click.x() - dragOffsetX));
            int ny = Math.max(40, Math.min(this.height - 52, (int) click.y() - dragOffsetY));
            dragging.setPosition(nx, ny);
            return true;
        }
        return super.mouseDragged(click, deltaX, deltaY);
    }

    @Override
    public boolean mouseReleased(Click click) {
        if (click.button() == 0 && dragging != null) {
            dragging = null;
            return true;
        }
        return super.mouseReleased(click);
    }

    @Override
    public boolean shouldPause() {
        return false;
    }
}
