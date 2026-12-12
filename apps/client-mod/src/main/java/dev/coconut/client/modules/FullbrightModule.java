package dev.coconut.client.modules;

import dev.coconut.api.module.CoconutModule;
import dev.coconut.api.module.ModuleCategory;
import net.minecraft.client.MinecraftClient;

public class FullbrightModule extends CoconutModule {
    private double previousGamma = 1.0;

    public FullbrightModule() {
        super("Fullbright", "Maximale Helligkeit in Höhlen", ModuleCategory.RENDER);
    }

    @Override
    protected void onEnable() {
        MinecraftClient mc = MinecraftClient.getInstance();
        previousGamma = mc.options.getGamma().getValue();
        mc.options.getGamma().setValue(16.0);
    }

    @Override
    protected void onDisable() {
        MinecraftClient.getInstance().options.getGamma().setValue(previousGamma);
    }
}
