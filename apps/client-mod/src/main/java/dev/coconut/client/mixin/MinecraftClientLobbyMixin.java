package dev.coconut.client.mixin;

import dev.coconut.client.lobby.CoconutLobbyScene;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.multiplayer.ConnectScreen;
import net.minecraft.client.world.ClientWorld;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(MinecraftClient.class)
public class MinecraftClientLobbyMixin {
    @Inject(method = "tick", at = @At("RETURN"))
    private void coconut$tickLobby(CallbackInfo ci) {
        CoconutLobbyScene.onClientTick();
    }

    @Inject(method = "setScreen", at = @At("HEAD"))
    private void coconut$stopLobbyOnConnect(Screen screen, CallbackInfo ci) {
        if (screen instanceof ConnectScreen && !CoconutLobbyScene.isSwappedIn()) {
            CoconutLobbyScene.stop();
        }
    }

    @Inject(method = "joinWorld", at = @At("HEAD"))
    private void coconut$stopLobbyOnJoin(ClientWorld world, CallbackInfo ci) {
        if (!CoconutLobbyScene.isSwappedIn()) {
            CoconutLobbyScene.stop();
        }
    }
}
