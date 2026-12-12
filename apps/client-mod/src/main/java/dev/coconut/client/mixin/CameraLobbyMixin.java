package dev.coconut.client.mixin;

import dev.coconut.client.lobby.CoconutLobbyScene;
import net.minecraft.client.network.ClientPlayerEntity;
import net.minecraft.client.render.Camera;
import net.minecraft.entity.Entity;
import net.minecraft.world.World;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(value = Camera.class, priority = 2000)
public abstract class CameraLobbyMixin {
    @Shadow
    private boolean thirdPerson;

    @Shadow
    protected abstract void setRotation(float yaw, float pitch);

    @Shadow
    protected abstract void setPos(double x, double y, double z);

    @Inject(method = "update", at = @At("TAIL"))
    private void coconut$holdLobbyCamera(World area, Entity focusedEntity, boolean thirdPerson, boolean inverseView, float tickProgress, CallbackInfo ci) {
        ClientPlayerEntity rig = CoconutLobbyScene.getCameraRig();
        if (rig == null) return;
        this.thirdPerson = false;
        this.setRotation(rig.getYaw(tickProgress), rig.getPitch(tickProgress));
        this.setPos(rig.getX(), rig.getY() + rig.getStandingEyeHeight(), rig.getZ());
    }
}
