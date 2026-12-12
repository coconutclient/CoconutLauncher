package dev.coconut.client.hud;

import dev.coconut.api.hud.HudElement;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.entity.EquipmentSlot;
import net.minecraft.item.ItemStack;

public class ArmorHudElement extends HudElement {
    private static final EquipmentSlot[] SLOTS = {
            EquipmentSlot.HEAD,
            EquipmentSlot.CHEST,
            EquipmentSlot.LEGS,
            EquipmentSlot.FEET
    };

    public ArmorHudElement() {
        super("armor", "Armor HUD", 10, 144);
    }

    @Override
    public void render(DrawContext context) {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player == null) return;

        int x = getX();
        int y = getY();
        int count = 0;
        for (EquipmentSlot slot : SLOTS) {
            if (!mc.player.getEquippedStack(slot).isEmpty()) count++;
        }
        if (count == 0) return;

        int w = count * 18 + 6;
        context.fill(x - 4, y - 3, x + w, y + 19, 0x820B0E14);
        context.fill(x - 4, y - 3, x + w, y - 2, 0x38FFFFFF);
        context.fill(x - 4, y + 18, x + w, y + 19, 0x1AFFFFFF);

        int ix = x;
        for (EquipmentSlot slot : SLOTS) {
            ItemStack stack = mc.player.getEquippedStack(slot);
            if (stack.isEmpty()) continue;
            context.drawItem(stack, ix, y);
            context.drawStackOverlay(mc.textRenderer, stack, ix, y);
            ix += 18;
        }
    }
}
