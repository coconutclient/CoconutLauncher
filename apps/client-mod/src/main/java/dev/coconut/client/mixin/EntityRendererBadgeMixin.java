package dev.coconut.client.mixin;

import dev.coconut.client.social.CoconutUserRegistry;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.LightmapTextureManager;
import net.minecraft.client.render.RenderLayers;
import net.minecraft.client.render.command.OrderedRenderCommandQueue;
import net.minecraft.client.render.entity.EntityRenderer;
import net.minecraft.client.render.entity.state.EntityRenderState;
import net.minecraft.client.render.entity.state.PlayerEntityRenderState;
import net.minecraft.client.render.state.CameraRenderState;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(EntityRenderer.class)
public abstract class EntityRendererBadgeMixin<S extends EntityRenderState> {
    @Unique
    private static final Identifier COCONUT_BADGE_TEX = Identifier.of("coconut-client", "textures/logo.png");

    @Inject(method = "renderLabelIfPresent", at = @At("TAIL"))
    private void coconut$renderNametagBadge(
            S state,
            MatrixStack matrices,
            OrderedRenderCommandQueue queue,
            CameraRenderState cameraRenderState,
            CallbackInfo ci
    ) {
        if (!(state instanceof PlayerEntityRenderState pState)) return;
        if (pState.displayName == null || pState.nameLabelPos == null) return;
        if (!CoconutUserRegistry.isCoconutUser(pState)) return;

        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc == null || mc.textRenderer == null) return;

        int textW = mc.textRenderer.getWidth(pState.displayName);
        float size = 9.0f;
        float x0 = -(textW / 2.0f) - size - 3.0f;
        float y0 = -0.5f;
        float x1 = x0 + size;
        float y1 = y0 + size;

        matrices.push();
        matrices.translate(pState.nameLabelPos.x, pState.nameLabelPos.y + 0.5, pState.nameLabelPos.z);
        matrices.multiply(cameraRenderState.orientation);
        matrices.scale(0.025f, -0.025f, 0.025f);

        int light = pState.light != 0 ? pState.light : LightmapTextureManager.MAX_LIGHT_COORDINATE;
        queue.submitCustom(matrices, RenderLayers.text(COCONUT_BADGE_TEX), (entry, vc) -> {
            vc.vertex(entry, x0, y1, 0.0f).color(255, 255, 255, 215).texture(0.0f, 1.0f).light(light);
            vc.vertex(entry, x1, y1, 0.0f).color(255, 255, 255, 215).texture(1.0f, 1.0f).light(light);
            vc.vertex(entry, x1, y0, 0.0f).color(255, 255, 255, 215).texture(1.0f, 0.0f).light(light);
            vc.vertex(entry, x0, y0, 0.0f).color(255, 255, 255, 215).texture(0.0f, 0.0f).light(light);
        });

        matrices.pop();
    }
}
