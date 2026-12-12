package dev.coconut.client.mixin;

import dev.coconut.client.lobby.CoconutLobbyScene;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(GameRenderer.class)
public class GameRendererLobbyMixin {
    @Inject(method = "render", at = @At("HEAD"))
    private void coconut$beginLobbyRender(CallbackInfo ci) {
        CoconutLobbyScene.onRenderHead();
    }

    @Inject(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/fog/FogRenderer;rotate()V"))
    private void coconut$endLobbyWorldRender(CallbackInfo ci) {
        CoconutLobbyScene.onLevelRendered();
    }

    @Inject(method = "render", at = @At("RETURN"))
    private void coconut$endLobbyRenderFallback(CallbackInfo ci) {
        CoconutLobbyScene.onLevelRendered();
    }
}
