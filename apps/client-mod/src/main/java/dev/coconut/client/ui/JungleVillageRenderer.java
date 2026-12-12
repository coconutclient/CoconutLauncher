package dev.coconut.client.ui;

import net.minecraft.block.BlockState;
import net.minecraft.block.Blocks;
import net.minecraft.client.gui.render.SpecialGuiElementRenderer;
import net.minecraft.client.render.LightmapTextureManager;
import net.minecraft.client.render.OverlayTexture;
import net.minecraft.client.render.VertexConsumerProvider;
import net.minecraft.client.render.block.BlockRenderManager;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.math.RotationAxis;

import java.util.ArrayList;
import java.util.List;

/**
 * Renders an authentic 3D Minecraft Jungle Village diorama using real BlockStates
 * directly inside the TitleScreen GUI via Fabric's SpecialGuiElementRenderer.
 */
public class JungleVillageRenderer extends SpecialGuiElementRenderer<JungleVillageRenderState> {
    private record PlacedBlock(int x, int y, int z, BlockState state) {}

    private static final List<PlacedBlock> VILLAGE_BLOCKS = buildVillage();
    private final BlockRenderManager blockRenderManager;

    public JungleVillageRenderer(
            VertexConsumerProvider.Immediate vertexConsumers,
            BlockRenderManager blockRenderManager
    ) {
        super(vertexConsumers);
        this.blockRenderManager = blockRenderManager;
    }

    @Override
    public Class<JungleVillageRenderState> getElementClass() {
        return JungleVillageRenderState.class;
    }

    @Override
    protected String getName() {
        return "coconut_jungle_village";
    }

    @Override
    protected float getYOffset(int height, int windowScaleFactor) {
        return height * 0.72F;
    }

    @Override
    protected void render(JungleVillageRenderState state, MatrixStack matrices) {
        matrices.push();
        float blockPx = 34.0F;
        matrices.scale(blockPx, -blockPx, blockPx);
        matrices.multiply(RotationAxis.POSITIVE_X.rotationDegrees(state.pitchDeg()));
        matrices.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(state.yawDeg()));
        matrices.translate(0.0F, -1.6F, 0.0F);

        for (PlacedBlock b : VILLAGE_BLOCKS) {
            matrices.push();
            matrices.translate(b.x() - 0.5F, b.y(), b.z() - 0.5F);
            this.blockRenderManager.renderBlockAsEntity(
                    b.state(),
                    matrices,
                    this.vertexConsumers,
                    LightmapTextureManager.MAX_LIGHT_COORDINATE,
                    OverlayTexture.DEFAULT_UV
            );
            matrices.pop();
        }

        // Interactive Coconut Daily Gift / Lantern Pedestal on the plaza
        matrices.push();
        matrices.translate(2.0F - 0.5F, 1.0F, 1.0F - 0.5F);
        BlockState giftBlock = state.rewardClaimed()
                ? Blocks.LANTERN.getDefaultState()
                : Blocks.GOLD_BLOCK.getDefaultState();
        this.blockRenderManager.renderBlockAsEntity(
                giftBlock,
                matrices,
                this.vertexConsumers,
                LightmapTextureManager.MAX_LIGHT_COORDINATE,
                OverlayTexture.DEFAULT_UV
        );
        matrices.pop();

        matrices.pop();
    }

    private static List<PlacedBlock> buildVillage() {
        List<PlacedBlock> list = new ArrayList<>();

        // Ground platform: Lush Moss + Mossy Cobblestone Plaza + Pond (no untinted gray grass)
        for (int x = -8; x <= 8; x++) {
            for (int z = -7; z <= 6; z++) {
                boolean isPath = (Math.abs(x) <= 1 && z >= -3 && z <= 4) || (z == 1 && x >= -3 && x <= 4);
                boolean isPond = (x >= 3 && z >= 2);
                BlockState ground = isPond
                        ? Blocks.LIGHT_BLUE_STAINED_GLASS.getDefaultState()
                        : (isPath ? Blocks.MOSSY_COBBLESTONE.getDefaultState() : Blocks.MOSS_BLOCK.getDefaultState());
                list.add(new PlacedBlock(x, 0, z, ground));
            }
        }

        // Cozy Jungle Village Hut (left-back: x=-4..-2, z=-4..-2)
        for (int y = 1; y <= 3; y++) {
            list.add(new PlacedBlock(-4, y, -4, Blocks.JUNGLE_LOG.getDefaultState()));
            list.add(new PlacedBlock(-2, y, -4, Blocks.JUNGLE_LOG.getDefaultState()));
            list.add(new PlacedBlock(-4, y, -2, Blocks.JUNGLE_LOG.getDefaultState()));
            list.add(new PlacedBlock(-2, y, -2, Blocks.JUNGLE_LOG.getDefaultState()));
        }
        for (int x = -4; x <= -2; x++) {
            for (int z = -4; z <= -2; z++) {
                list.add(new PlacedBlock(x, 4, z, Blocks.JUNGLE_PLANKS.getDefaultState()));
                if (x == -3 && z == -3) {
                    list.add(new PlacedBlock(x, 5, z, Blocks.JUNGLE_SLAB.getDefaultState()));
                }
            }
        }
        // Hut walls
        list.add(new PlacedBlock(-3, 1, -4, Blocks.JUNGLE_PLANKS.getDefaultState()));
        list.add(new PlacedBlock(-3, 2, -4, Blocks.JUNGLE_PLANKS.getDefaultState()));
        list.add(new PlacedBlock(-3, 3, -4, Blocks.JUNGLE_PLANKS.getDefaultState()));
        list.add(new PlacedBlock(-4, 1, -3, Blocks.JUNGLE_PLANKS.getDefaultState()));
        list.add(new PlacedBlock(-4, 2, -3, Blocks.GLASS_PANE.getDefaultState()));
        list.add(new PlacedBlock(-4, 3, -3, Blocks.JUNGLE_PLANKS.getDefaultState()));
        list.add(new PlacedBlock(-2, 1, -3, Blocks.JUNGLE_PLANKS.getDefaultState()));
        list.add(new PlacedBlock(-2, 2, -3, Blocks.GLASS_PANE.getDefaultState()));
        list.add(new PlacedBlock(-2, 3, -3, Blocks.JUNGLE_PLANKS.getDefaultState()));
        // Hut lantern
        list.add(new PlacedBlock(-1, 2, -2, Blocks.OAK_FENCE.getDefaultState()));
        list.add(new PlacedBlock(-1, 3, -2, Blocks.LANTERN.getDefaultState()));

        // Tall Jungle Tree (back-right: x=3, z=-3)
        for (int y = 1; y <= 5; y++) {
            list.add(new PlacedBlock(3, y, -3, Blocks.JUNGLE_LOG.getDefaultState()));
        }
        for (int lx = 2; lx <= 4; lx++) {
            for (int lz = -4; lz <= -2; lz++) {
                list.add(new PlacedBlock(lx, 5, lz, Blocks.JUNGLE_LEAVES.getDefaultState()));
                if (Math.abs(lx - 3) + Math.abs(lz + 3) <= 1) {
                    list.add(new PlacedBlock(lx, 6, lz, Blocks.JUNGLE_LEAVES.getDefaultState()));
                }
            }
        }

        // Second Jungle Tree (front-left: x=-4, z=2)
        for (int y = 1; y <= 4; y++) {
            list.add(new PlacedBlock(-4, y, 2, Blocks.JUNGLE_LOG.getDefaultState()));
        }
        for (int lx = -5; lx <= -3; lx++) {
            for (int lz = 1; lz <= 3; lz++) {
                list.add(new PlacedBlock(lx, 4, lz, Blocks.JUNGLE_LEAVES.getDefaultState()));
            }
        }
        list.add(new PlacedBlock(-4, 5, 2, Blocks.JUNGLE_LEAVES.getDefaultState()));

        // Bamboo & Campfire & Lantern Post on Plaza
        list.add(new PlacedBlock(1, 1, -2, Blocks.CAMPFIRE.getDefaultState()));
        list.add(new PlacedBlock(2, 1, -1, Blocks.BAMBOO.getDefaultState()));
        list.add(new PlacedBlock(2, 2, -1, Blocks.BAMBOO.getDefaultState()));
        list.add(new PlacedBlock(2, 3, -1, Blocks.BAMBOO.getDefaultState()));
        list.add(new PlacedBlock(-2, 1, 2, Blocks.OAK_FENCE.getDefaultState()));
        list.add(new PlacedBlock(-2, 2, 2, Blocks.LANTERN.getDefaultState()));

        return list;
    }
}
