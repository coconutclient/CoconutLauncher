package dev.coconut.client.ui;

import net.minecraft.client.gui.ScreenRect;
import net.minecraft.client.gui.render.state.special.SpecialGuiElementRenderState;
import org.jetbrains.annotations.Nullable;

public record JungleVillageRenderState(
        int x1,
        int y1,
        int x2,
        int y2,
        float scale,
        float yawDeg,
        float pitchDeg,
        boolean rewardClaimed,
        @Nullable ScreenRect scissorArea,
        @Nullable ScreenRect bounds
) implements SpecialGuiElementRenderState {
    public static JungleVillageRenderState create(
            int x1,
            int y1,
            int x2,
            int y2,
            float scale,
            float yawDeg,
            float pitchDeg,
            boolean rewardClaimed
    ) {
        return new JungleVillageRenderState(
                x1,
                y1,
                x2,
                y2,
                scale,
                yawDeg,
                pitchDeg,
                rewardClaimed,
                null,
                SpecialGuiElementRenderState.createBounds(x1, y1, x2, y2, null)
        );
    }
}
