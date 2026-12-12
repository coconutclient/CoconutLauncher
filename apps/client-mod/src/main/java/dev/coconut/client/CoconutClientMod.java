package dev.coconut.client;

import dev.coconut.api.CoconutAddon;
import dev.coconut.api.CoconutApi;
import dev.coconut.api.hud.HudElement;
import dev.coconut.api.module.CoconutModule;
import dev.coconut.client.hud.ArmorHudElement;
import dev.coconut.client.hud.ClockHudElement;
import dev.coconut.client.hud.CoordsHudElement;
import dev.coconut.client.hud.DirectionHudElement;
import dev.coconut.client.hud.FpsHudElement;
import dev.coconut.client.hud.KeystrokesHudElement;
import dev.coconut.client.hud.PingHudElement;
import dev.coconut.client.modules.AutoGgModule;
import dev.coconut.client.modules.FullbrightModule;
import dev.coconut.client.modules.QuickWaypointModule;
import dev.coconut.client.modules.ToggleSprintModule;
import dev.coconut.client.modules.ZoomModule;
import dev.coconut.client.ui.CoconutClickGuiScreen;
import dev.coconut.client.ui.CoconutTitleScreen;
import dev.coconut.client.ui.JungleVillageRenderer;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.HudRenderCallback;
import net.fabricmc.fabric.api.client.rendering.v1.SpecialGuiElementRegistry;
import net.fabricmc.fabric.api.resource.ResourceManagerHelper;
import net.fabricmc.fabric.api.resource.ResourcePackActivationType;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.InputUtil;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;
import org.lwjgl.glfw.GLFW;

public class CoconutClientMod implements ClientModInitializer {
    private static KeyBinding openMenuKey;

    @Override
    public void onInitializeClient() {
        CoconutApi api = CoconutApi.getInstance();

        // Automatic built-in Coconut Clean UI Resource Pack
        FabricLoader.getInstance().getModContainer("coconut-client").ifPresent(container ->
                ResourceManagerHelper.registerBuiltinResourcePack(
                        Identifier.of("coconut-client", "clean_ui"),
                        container,
                        Text.literal("Coconut Clean UI"),
                        ResourcePackActivationType.DEFAULT_ENABLED
                )
        );

        // Register 3D Jungle Village diorama renderer for TitleScreen
        SpecialGuiElementRegistry.register(ctx ->
                new JungleVillageRenderer(ctx.vertexConsumers(), ctx.client().getBlockRenderManager())
        );

        // Built-in Modules & HUD
        api.registerModule(new ToggleSprintModule());
        api.registerModule(new ZoomModule());
        api.registerModule(new FullbrightModule());
        api.registerModule(new QuickWaypointModule());
        api.registerModule(new AutoGgModule());

        api.registerHudElement(new FpsHudElement());
        api.registerHudElement(new CoordsHudElement());
        api.registerHudElement(new KeystrokesHudElement());
        api.registerHudElement(new ArmorHudElement());
        api.registerHudElement(new DirectionHudElement());
        api.registerHudElement(new PingHudElement());
        api.registerHudElement(new ClockHudElement());

        // External Addon Discovery via Fabric entrypoint "coconut-addon"
        FabricLoader.getInstance()
                .getEntrypoints("coconut-addon", CoconutAddon.class)
                .forEach(addon -> addon.onInitialize(api));

        openMenuKey = KeyBindingHelper.registerKeyBinding(new KeyBinding(
                "key.coconut.menu",
                InputUtil.Type.KEYSYM,
                GLFW.GLFW_KEY_RIGHT_SHIFT,
                KeyBinding.Category.MISC
        ));

        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            if (client.currentScreen instanceof TitleScreen) {
                client.setScreen(new CoconutTitleScreen());
            }
            while (openMenuKey.wasPressed()) {
                client.setScreen(new CoconutClickGuiScreen());
            }
            for (CoconutModule module : api.getModules()) {
                if (module.isEnabled()) {
                    module.onTick();
                }
            }
        });

        HudRenderCallback.EVENT.register((drawContext, tickCounter) -> {
            for (HudElement element : api.getHudElements()) {
                if (element.isEnabled()) {
                    element.render(drawContext);
                }
            }
        });
    }
}
