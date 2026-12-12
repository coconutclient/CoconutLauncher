package dev.coconut.client.modules;

import dev.coconut.api.module.CoconutModule;
import dev.coconut.api.module.ModuleCategory;
import dev.coconut.api.setting.Setting;
import org.lwjgl.glfw.GLFW;

public class ZoomModule extends CoconutModule {
    private final Setting<Double> zoomFactor = registerSetting(new Setting<>("Zoom Factor", 4.0));

    public ZoomModule() {
        super("Zoom", "Optifine-ähnlicher Kamera-Zoom", ModuleCategory.RENDER);
        setKeybind(GLFW.GLFW_KEY_C);
    }

    public double getZoomFactor() {
        return zoomFactor.getValue();
    }
}
