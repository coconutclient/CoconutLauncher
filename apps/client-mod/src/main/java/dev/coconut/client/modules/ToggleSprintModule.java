package dev.coconut.client.modules;

import dev.coconut.api.module.CoconutModule;
import dev.coconut.api.module.ModuleCategory;
import net.minecraft.client.MinecraftClient;

public class ToggleSprintModule extends CoconutModule {
    public ToggleSprintModule() {
        super("ToggleSprint", "Hält Sprinten automatisch aktiv", ModuleCategory.MOVEMENT);
    }

    @Override
    public void onTick() {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player != null && mc.options.forwardKey.isPressed()) {
            mc.player.setSprinting(true);
        }
    }
}
