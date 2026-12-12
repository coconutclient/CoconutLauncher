package dev.coconut.client.lobby;

import com.mojang.authlib.GameProfile;
import net.fabricmc.fabric.api.event.registry.DynamicRegistries;
import net.minecraft.block.Block;
import net.minecraft.block.BlockState;
import net.minecraft.block.Blocks;
import net.minecraft.block.entity.BlockEntity;
import net.minecraft.block.entity.BlockEntityType;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ClientConnectionState;
import net.minecraft.client.network.ClientPlayNetworkHandler;
import net.minecraft.client.network.ClientPlayerEntity;
import net.minecraft.client.network.ClientPlayerInteractionManager;
import net.minecraft.client.network.OtherClientPlayerEntity;
import net.minecraft.client.option.Perspective;
import net.minecraft.client.recipebook.ClientRecipeBook;
import net.minecraft.client.session.telemetry.TelemetrySender;
import net.minecraft.client.session.telemetry.WorldSession;
import net.minecraft.client.world.ClientChunkLoadProgress;
import net.minecraft.client.world.ClientChunkManager;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.entity.Entity;
import net.minecraft.entity.EntityType;
import net.minecraft.entity.SpawnReason;
import net.minecraft.entity.player.PlayerModelPart;
import net.minecraft.entity.player.PlayerSkinType;
import net.minecraft.entity.player.SkinTextures;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.client.util.DefaultSkinHelper;
import net.minecraft.util.AssetInfo;
import net.minecraft.nbt.NbtCompound;
import net.minecraft.nbt.NbtElement;
import net.minecraft.nbt.NbtIo;
import net.minecraft.nbt.NbtList;
import net.minecraft.nbt.NbtOps;
import net.minecraft.nbt.NbtSizeTracker;
import net.minecraft.nbt.NbtString;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.network.ClientConnection;
import net.minecraft.network.NetworkSide;
import net.minecraft.network.packet.s2c.play.ChunkData;
import net.minecraft.registry.CombinedDynamicRegistries;
import net.minecraft.registry.DynamicRegistryManager;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.registry.RegistryEntryLookup;
import net.minecraft.registry.RegistryKey;
import net.minecraft.registry.RegistryKeys;
import net.minecraft.registry.RegistryLoader;
import net.minecraft.registry.RegistryWrapper;
import net.minecraft.registry.ServerDynamicRegistryType;
import net.minecraft.registry.entry.RegistryEntry;
import net.minecraft.registry.tag.TagGroupLoader;
import net.minecraft.resource.LifecycledResourceManagerImpl;
import net.minecraft.resource.ResourcePack;
import net.minecraft.resource.ResourcePackManager;
import net.minecraft.resource.ResourceType;
import net.minecraft.resource.VanillaDataPackProvider;
import net.minecraft.resource.featuretoggle.FeatureFlags;
import net.minecraft.server.ServerLinks;
import net.minecraft.stat.StatHandler;
import net.minecraft.state.StateManager;
import net.minecraft.state.property.Property;
import net.minecraft.util.Identifier;
import net.minecraft.util.PlayerInput;
import net.minecraft.util.collection.PackedIntegerArray;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.ChunkPos;
import net.minecraft.util.math.ChunkSectionPos;
import net.minecraft.util.math.MathHelper;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.Difficulty;
import net.minecraft.world.LightType;
import net.minecraft.world.World;
import net.minecraft.world.biome.Biome;
import net.minecraft.world.chunk.ChunkNibbleArray;
import net.minecraft.world.chunk.ChunkSection;
import net.minecraft.world.chunk.ChunkStatus;
import net.minecraft.world.chunk.PalettedContainer;
import net.minecraft.world.chunk.PalettesFactory;
import net.minecraft.world.chunk.ReadableContainer;
import net.minecraft.world.chunk.UpgradeData;
import net.minecraft.world.chunk.WorldChunk;
import net.minecraft.world.chunk.light.LightingProvider;
import net.minecraft.world.dimension.DimensionType;
import net.minecraft.world.dimension.DimensionTypes;
import net.minecraft.world.Heightmap;
import net.minecraft.world.tick.ChunkTickScheduler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.InputStream;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Renders a real, live 3D Minecraft world scene (e.g. Winterdorf / snowy_village)
 * behind the Coconut Title Screen using a client-side ClientWorld, real lighting,
 * sky/snow, and the player's own 3D avatar standing in the village.
 */
public final class CoconutLobbyScene {
    private static final Logger LOGGER = LoggerFactory.getLogger("CoconutLobby");
    private static final long MAX_NBT_BYTES = 64L * 1024L * 1024L;
    private static final int SECTION_CELLS = 4096;
    private static final int SECTION_SHIFT = 4;
    private static final int SECTION_AXIS = 15;
    private static final String FALLBACK_BIOME = "minecraft:plains";

    public static final List<SceneOption> SCENES = List.of(
        new SceneOption("snowy_village", "Winterdorf"),
        new SceneOption("cherry_grove", "Kirschblüten"),
        new SceneOption("desert_village", "Wüstendorf"),
        new SceneOption("lush_cave", "Tropfsteinhöhle")
    );

    public record SceneOption(String id, String label) {}

    private static DynamicRegistryManager.Immutable cachedRegistries;

    private static String currentSceneId = "snowy_village";
    private static boolean activeDesired = false;
    private static boolean loading = false;
    private static boolean failed = false;

    private static ClientWorld sceneWorld;
    private static ClientPlayNetworkHandler sceneNetwork;
    private static ClientPlayerInteractionManager sceneInteraction;
    private static ClientPlayerEntity cameraRig;
    private static OtherClientPlayerEntity avatar;

    private static Vec3d baseCamPos = Vec3d.ZERO;
    private static float baseCamYaw = 0f;
    private static float baseCamPitch = 8f;
    private static float baseAvatarYaw = 180f;
    private static float cursorOffsetX = 0f; // -1..1
    private static float cursorOffsetY = 0f; // -1..1
    private static float smoothYawOffset = 0f;
    private static float smoothPitchOffset = 0f;
    private static boolean avatarHovered = false;
    private static boolean avatarDragging = false;
    private static float smoothZoom = 0f;
    private static float targetDragYaw = 0f;
    private static float smoothDragYaw = 0f;
    private static long sceneTimeOfDay = 5000L;

    // Saved state while temporarily swapped into GameRenderer / Tick
    private static boolean swappedIn = false;
    private static boolean savedHudHidden = false;
    private static ClientWorld savedWorld;
    private static ClientPlayerEntity savedPlayer;
    private static ClientPlayerInteractionManager savedInteraction;
    private static Entity savedCamera;
    private static Perspective savedPerspective;

    private CoconutLobbyScene() {}

    public static String getCurrentSceneId() {
        return currentSceneId;
    }

    public static boolean isReady() {
        return sceneWorld != null && cameraRig != null && !failed;
    }

    public static boolean isSwappedIn() {
        return swappedIn;
    }

    public static ClientPlayerEntity getCameraRig() {
        return swappedIn ? cameraRig : null;
    }

    public static SkinTextures getAvatarSkin() {
        return avatar != null ? avatar.getSkin() : null;
    }

    public static void setCursorOffset(float nx, float ny) {
        cursorOffsetX = MathHelper.clamp(nx, -1f, 1f);
        cursorOffsetY = MathHelper.clamp(ny, -1f, 1f);
    }

    public static boolean isPointOnAvatar(double mouseX, double mouseY, int screenW, int screenH) {
        if (screenW <= 0 || screenH <= 0 || avatar == null) return false;
        double padX = smoothZoom > 0.25f ? 0.10 : 0.065;
        double padY = smoothZoom > 0.25f ? 0.22 : 0.16;
        double cx = 0.50;
        double cy = 0.53;
        return mouseX >= screenW * (cx - padX)
                && mouseX <= screenW * (cx + padX)
                && mouseY >= screenH * (cy - padY)
                && mouseY <= screenH * (cy + padY);
    }

    public static void setAvatarHovered(boolean hovered) {
        avatarHovered = hovered;
    }

    public static boolean isAvatarDragging() {
        return avatarDragging;
    }

    public static void setAvatarDragging(boolean dragging) {
        avatarDragging = dragging;
    }

    public static void addAvatarDragYaw(float deltaYaw) {
        targetDragYaw += deltaYaw;
    }

    public static void ensureActive() {
        activeDesired = true;
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.world != null && !swappedIn) {
            return; // Real world is loaded
        }
        if (sceneWorld == null && !loading && !failed) {
            loadScene(currentSceneId);
        }
    }

    public static void switchScene(String sceneId) {
        if (sceneId == null || sceneId.equals(currentSceneId) && sceneWorld != null) return;
        currentSceneId = sceneId;
        failed = false;
        disposeSceneOnly();
        loadScene(sceneId);
    }

    public static void stop() {
        activeDesired = false;
        endSwap();
        disposeSceneOnly();
        failed = false;
    }

    private static void disposeSceneOnly() {
        endSwap();
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc != null && mc.world == null) {
            try {
                if (mc.worldRenderer != null) mc.worldRenderer.setWorld(null);
            } catch (Throwable ignored) {}
        }
        sceneWorld = null;
        sceneNetwork = null;
        sceneInteraction = null;
        cameraRig = null;
        avatar = null;
    }

    private static synchronized DynamicRegistryManager.Immutable getOrLoadRegistries() {
        if (cachedRegistries != null) return cachedRegistries;
        ResourcePackManager packManager = VanillaDataPackProvider.createClientManager();
        packManager.scanPacks();
        packManager.setEnabledProfiles(List.of("vanilla"));
        List<ResourcePack> packs = packManager.createResourcePacks();
        try (LifecycledResourceManagerImpl resources = new LifecycledResourceManagerImpl(ResourceType.SERVER_DATA, packs)) {
            CombinedDynamicRegistries<ServerDynamicRegistryType> layers = ServerDynamicRegistryType.createCombinedDynamicRegistries();
            List<Registry.PendingTagLoad<?>> staticTags = TagGroupLoader.startReload(resources, layers.get(ServerDynamicRegistryType.STATIC));
            List<RegistryWrapper.Impl<?>> lookups = TagGroupLoader.collectRegistries(
                layers.getPrecedingRegistryManagers(ServerDynamicRegistryType.WORLDGEN),
                staticTags
            );
            DynamicRegistryManager.Immutable worldgen = RegistryLoader.loadFromResource(
                resources,
                lookups,
                DynamicRegistries.getDynamicRegistries()
            );
            List<RegistryWrapper.Impl<?>> dimLookups = new ArrayList<>(lookups);
            worldgen.streamAllRegistries().forEach(e -> dimLookups.add(e.value()));
            DynamicRegistryManager.Immutable dimensions = RegistryLoader.loadFromResource(
                resources,
                dimLookups,
                RegistryLoader.DIMENSION_REGISTRIES
            );
            staticTags.forEach(Registry.PendingTagLoad::apply);
            cachedRegistries = layers
                .with(ServerDynamicRegistryType.WORLDGEN, worldgen)
                .with(ServerDynamicRegistryType.DIMENSIONS, dimensions)
                .getCombinedRegistryManager();
            return cachedRegistries;
        } catch (Throwable t) {
            throw new IllegalStateException("Failed to load vanilla registries for Coconut Lobby", t);
        }
    }

    private static void loadScene(String sceneId) {
        loading = true;
        try {
            MinecraftClient mc = MinecraftClient.getInstance();
            String path = "/assets/coconut/scenes/" + sceneId + ".nbt.gz";
            NbtCompound root;
            try (InputStream is = CoconutLobbyScene.class.getResourceAsStream(path)) {
                if (is == null) {
                    throw new IllegalStateException("Missing scene resource: " + path);
                }
                root = NbtIo.readCompressed(is, NbtSizeTracker.of(MAX_NBT_BYTES));
            }

            DynamicRegistryManager.Immutable registries = getOrLoadRegistries();
            GameProfile profile = mc.getGameProfile();
            if (profile == null) {
                profile = new GameProfile(UUID.randomUUID(), "Steve");
            }

            ClientConnection connection = new ClientConnection(NetworkSide.CLIENTBOUND);
            ClientConnectionState connState = new ClientConnectionState(
                new ClientChunkLoadProgress(),
                profile,
                new WorldSession(TelemetrySender.NOOP, false, Duration.ZERO, "coconut-lobby"),
                registries,
                FeatureFlags.VANILLA_FEATURES,
                "coconut",
                null,
                null,
                Collections.emptyMap(),
                null,
                Collections.emptyMap(),
                ServerLinks.EMPTY,
                Collections.emptyMap(),
                false
            );
            ClientPlayNetworkHandler network = new ClientPlayNetworkHandler(mc, connection, connState);

            RegistryEntry<DimensionType> dimEntry = registries
                .getOrThrow(RegistryKeys.DIMENSION_TYPE)
                .getOrThrow(DimensionTypes.OVERWORLD);

            int[] anchorArr = root.getIntArray("anchor").orElse(new int[]{0, 70, 0});
            BlockPos anchor = new BlockPos(anchorArr[0], anchorArr[1], anchorArr[2]);
            int radius = root.getInt("radius", 4);

            ClientWorld.Properties props = new ClientWorld.Properties(Difficulty.PEACEFUL, false, false);
            ClientWorld world = new ClientWorld(
                network,
                props,
                World.OVERWORLD,
                dimEntry,
                radius + 2,
                2,
                mc.worldRenderer,
                false,
                0L,
                63
            );

            // Compute camera & avatar placement before initializing WorldRenderer so BuiltChunkStorage centers on the scene
            computeStagePlacement(root, anchor);

            ClientPlayerInteractionManager interaction = new ClientPlayerInteractionManager(mc, network);
            ClientPlayerEntity rig = interaction.createPlayer(world, new StatHandler(), new ClientRecipeBook(), PlayerInput.DEFAULT, false);
            rig.setNoGravity(true);
            rig.noClip = true;
            rig.setPosition(baseCamPos.x, baseCamPos.y - rig.getStandingEyeHeight(), baseCamPos.z);
            rig.setYaw(baseCamYaw);
            rig.setPitch(baseCamPitch);
            rig.lastYaw = baseCamYaw;
            rig.lastPitch = baseCamPitch;

            mc.options.getViewDistance().setValue(Math.max(6, radius + 2));

            ClientWorld prevWorld = mc.world;
            ClientPlayerEntity prevPlayer = mc.player;
            Entity prevCam = mc.getCameraEntity();
            mc.world = world;
            mc.player = rig;
            mc.setCameraEntity(rig);
            try {
                mc.worldRenderer.setWorld(world);
                mc.particleManager.setWorld(world);
                mc.gameRenderer.setWorld(world);

                ChunkPos center = new ChunkPos(anchor);
                populateWorld(world, root, center, radius);
                mc.worldRenderer.reload();
            } finally {
                mc.world = prevWorld;
                mc.player = prevPlayer;
                mc.setCameraEntity(prevCam);
            }

            // Warm, bright early winter sunrise for snowy_village (cozy golden morning light)
            if ("snowy_village".equals(sceneId)) {
                sceneTimeOfDay = 23500L;
            } else {
                long capturedTime = root.getLong("time", 5500L);
                sceneTimeOfDay = (capturedTime >= 1000L && capturedTime <= 12500L) ? capturedTime : 5500L;
            }
            world.setTime(sceneTimeOfDay, sceneTimeOfDay, false);

            // Spawn the real 3D player avatar standing in the village with real Mojang skin
            OtherClientPlayerEntity playerAvatar = new LobbyAvatarEntity(world, profile, mc);
            Vec3d avatarPos = computeAvatarPos(root, anchor);
            BlockPos checkPos = BlockPos.ofFloored(avatarPos).down();
            LOGGER.info("CoconutLobby check: avatarPos={}, blockBelow={}, chunksLoaded={}",
                avatarPos, world.getBlockState(checkPos), world.getChunkManager().getLoadedChunkCount());
            playerAvatar.setPosition(avatarPos.x, avatarPos.y, avatarPos.z);
            playerAvatar.setYaw(baseAvatarYaw);
            playerAvatar.setHeadYaw(baseAvatarYaw);
            playerAvatar.setBodyYaw(baseAvatarYaw);
            playerAvatar.lastYaw = baseAvatarYaw;
            playerAvatar.lastHeadYaw = baseAvatarYaw;
            playerAvatar.lastBodyYaw = baseAvatarYaw;
            playerAvatar.setPitch(0f);
            world.addEntity(playerAvatar);

            // Add subtle warm ambient light + cozy lanterns, campfire & festive spruce on the winter plaza
            if ("snowy_village".equals(sceneId)) {
                BlockPos lightPos = BlockPos.ofFloored(avatarPos).up(2);
                if (world.getBlockState(lightPos).isAir()) {
                    world.setBlockState(lightPos, Blocks.LIGHT.getDefaultState(), 3);
                }
                int[][] lanternOffsets = { {-2, 1}, {2, 1} };
                for (int[] off : lanternOffsets) {
                    BlockPos basePos = BlockPos.ofFloored(avatarPos).add(off[0], 0, off[1]);
                    var cur = world.getBlockState(basePos);
                    if (world.getBlockState(basePos.down()).isSolidBlock(world, basePos.down())
                            && (cur.isAir() || cur.isOf(Blocks.SNOW))
                            && world.getBlockState(basePos.up()).isAir()) {
                        world.setBlockState(basePos, Blocks.SPRUCE_FENCE.getDefaultState(), 3);
                        world.setBlockState(basePos.up(), Blocks.LANTERN.getDefaultState(), 3);
                    }
                }
                BlockPos firePos = BlockPos.ofFloored(avatarPos).add(-3, 0, 0);
                var fireCur = world.getBlockState(firePos);
                if (world.getBlockState(firePos.down()).isSolidBlock(world, firePos.down())
                        && (fireCur.isAir() || fireCur.isOf(Blocks.SNOW))) {
                    world.setBlockState(firePos, Blocks.CAMPFIRE.getDefaultState(), 3);
                }
                BlockPos treeBase = BlockPos.ofFloored(avatarPos).add(3, 0, -1);
                var treeCur = world.getBlockState(treeBase);
                if (world.getBlockState(treeBase.down()).isSolidBlock(world, treeBase.down())
                        && (treeCur.isAir() || treeCur.isOf(Blocks.SNOW))) {
                    world.setBlockState(treeBase, Blocks.SPRUCE_LOG.getDefaultState(), 3);
                    world.setBlockState(treeBase.up(1), Blocks.SPRUCE_LEAVES.getDefaultState(), 3);
                    world.setBlockState(treeBase.up(2), Blocks.SPRUCE_LEAVES.getDefaultState(), 3);
                    world.setBlockState(treeBase.up(3), Blocks.LANTERN.getDefaultState(), 3);
                    int[][] leafRing = { {1, 0}, {-1, 0}, {0, 1}, {0, -1} };
                    for (int[] lOff : leafRing) {
                        BlockPos lp = treeBase.add(lOff[0], 1, lOff[1]);
                        if (world.getBlockState(lp).isAir()) {
                            world.setBlockState(lp, Blocks.SPRUCE_LEAVES.getDefaultState(), 3);
                        }
                    }
                }
            }

            sceneWorld = world;
            sceneNetwork = network;
            sceneInteraction = interaction;
            cameraRig = rig;
            avatar = playerAvatar;
            LOGGER.info("Loaded Coconut 3D lobby scene '{}' at anchor {}", sceneId, anchor);
        } catch (Throwable t) {
            LOGGER.error("Failed to load Coconut 3D lobby scene '{}'", sceneId, t);
            failed = true;
            disposeSceneOnly();
        } finally {
            loading = false;
        }
    }

    private static void computeStagePlacement(NbtCompound root, BlockPos anchor) {
        Optional<NbtCompound> stageOpt = root.getCompound("stage");
        if (stageOpt.isPresent()) {
            NbtCompound stage = stageOpt.get();
            int[] spotArr = stage.getIntArray("spot").orElse(null);
            if (spotArr != null && spotArr.length >= 3) {
                Vec3d aim = new Vec3d(spotArr[0] + 0.5, spotArr[1] + 1.35, spotArr[2] + 0.5);
                double heading = stage.getDouble("heading", 0.0);
                float pitch = Math.min(stage.getFloat("pitch", 13.0f), 13.5f);
                double dist = Math.min(stage.getDouble("distance", 9.0), 9.5);
                double forwardX = Math.sin(heading);
                double forwardZ = Math.cos(heading);
                double pitchRad = Math.toRadians(pitch);
                baseCamPos = aim.add(
                    -forwardX * Math.cos(pitchRad) * dist,
                    Math.sin(pitchRad) * dist,
                    -forwardZ * Math.cos(pitchRad) * dist
                );
                baseCamYaw = (float) Math.toDegrees(Math.atan2(-(aim.x - baseCamPos.x), aim.z - baseCamPos.z));
                baseCamPitch = pitch;
                baseAvatarYaw = baseCamYaw + 162f;
                return;
            }
        }
        // Fallback if no stage compound
        baseCamYaw = 35f;
        baseCamPitch = 12f;
        baseAvatarYaw = 215f;
        double yawRad = Math.toRadians(baseCamYaw);
        double pitchRad = Math.toRadians(baseCamPitch);
        Vec3d aim = new Vec3d(anchor.getX() + 0.5, anchor.getY() + 1.5, anchor.getZ() + 0.5);
        Vec3d forward = new Vec3d(-Math.sin(yawRad) * Math.cos(pitchRad), -Math.sin(pitchRad), Math.cos(yawRad) * Math.cos(pitchRad));
        baseCamPos = aim.subtract(forward.multiply(6.5));
    }

    private static Vec3d computeAvatarPos(NbtCompound root, BlockPos anchor) {
        Optional<NbtCompound> stageOpt = root.getCompound("stage");
        if (stageOpt.isPresent()) {
            int[] spotArr = stageOpt.get().getIntArray("spot").orElse(null);
            if (spotArr != null && spotArr.length >= 3) {
                return new Vec3d(spotArr[0] + 0.5, spotArr[1], spotArr[2] + 0.5);
            }
        }
        return new Vec3d(anchor.getX() + 0.5, anchor.getY(), anchor.getZ() + 0.5);
    }

    private static void populateWorld(ClientWorld world, NbtCompound root, ChunkPos center, int radius) {
        ClientChunkManager cache = world.getChunkManager();
        LightingProvider lightEngine = world.getLightingProvider();
        PalettesFactory factory = PalettesFactory.fromRegistryManager(world.getRegistryManager());
        RegistryWrapper.Impl<Biome> biomeLookup = world.getRegistryManager().getOrThrow(RegistryKeys.BIOME);
        RegistryEntryLookup<Block> blockLookup = world.getRegistryManager().getOrThrow(RegistryKeys.BLOCK);
        RegistryWrapper.Impl<BlockEntityType<?>> blockEntityTypes = world.getRegistryManager().getOrThrow(RegistryKeys.BLOCK_ENTITY_TYPE);

        Map<ChunkPos, Integer> filled = new HashMap<>();
        cache.setChunkMapCenter(center.x, center.z);

        NbtList chunks = root.getListOrEmpty("chunks");
        for (int i = 0; i < chunks.size(); i++) {
            NbtCompound tag = chunks.getCompoundOrEmpty(i);
            ChunkPos pos = new ChunkPos(tag.getInt("x", 0), tag.getInt("z", 0));
            ChunkSection[] sections = new ChunkSection[world.countVerticalSections()];
            for (int s = 0; s < sections.length; s++) {
                sections[s] = new ChunkSection(factory);
            }

            List<SectionLight> lights = new ArrayList<>();
            NbtList sectionList = tag.getListOrEmpty("sections");
            for (int s = 0; s < sectionList.size(); s++) {
                NbtCompound sec = sectionList.getCompoundOrEmpty(s);
                int sectionY = sec.getInt("y", 0);
                int index = world.sectionCoordToIndex(sectionY);
                if (index < 0 || index >= sections.length) continue;

                PalettedContainer<BlockState> states = factory.getBlockStateContainer();
                Optional<NbtCompound> blocksOpt = sec.getCompound("blocks");
                if (blocksOpt.isPresent()) {
                    NbtCompound blocksTag = blocksOpt.get();
                    var parsed = factory.blockStatesContainerCodec().parse(NbtOps.INSTANCE, blocksTag);
                    if (parsed.result().isPresent()) {
                        states = parsed.result().get();
                    } else {
                        states = parseForeignBlocks(blocksTag, factory.getBlockStateContainer(), blockLookup);
                    }
                }

                NbtCompound biomeTag = sanitizeBiomes(sec.getCompoundOrEmpty("biomes"), biomeLookup);
                ReadableContainer<RegistryEntry<Biome>> biomes = factory.biomeContainerCodec()
                    .parse(NbtOps.INSTANCE, biomeTag)
                    .result()
                    .orElseGet(factory::getBiomeContainer);

                sections[index] = new ChunkSection(states, biomes);
                lights.add(new SectionLight(sectionY, readLight(sec, "block_light"), readLight(sec, "sky_light")));
            }

            WorldChunk chunk = loadChunk(world, pos, sections);
            if (chunk == null) continue;

            int maxSec = world.getBottomSectionCoord() - 1;
            for (SectionLight sl : lights) {
                if (sl.y > maxSec) maxSec = sl.y;
                ChunkSectionPos lightPos = ChunkSectionPos.from(pos, sl.y);
                if (sl.block != null) lightEngine.enqueueSectionData(LightType.BLOCK, lightPos, sl.block);
                if (sl.sky != null) lightEngine.enqueueSectionData(LightType.SKY, lightPos, sl.sky);
            }
            filled.put(pos, maxSec);

            NbtList beList = tag.getListOrEmpty("block_entities");
            for (int b = 0; b < beList.size(); b++) {
                NbtCompound beTag = beList.getCompoundOrEmpty(b);
                BlockPos bePos = new BlockPos(
                    pos.getStartX() + (beTag.getInt("x", 0) & 15),
                    beTag.getInt("y", 0),
                    pos.getStartZ() + (beTag.getInt("z", 0) & 15)
                );
                if (world.isOutOfHeightLimit(bePos)) continue;
                BlockState state = chunk.getBlockState(bePos);
                Identifier id = Identifier.tryParse(beTag.getString("id", ""));
                if (id == null) continue;
                var typeOpt = blockEntityTypes.getOptional(RegistryKey.of(RegistryKeys.BLOCK_ENTITY_TYPE, id));
                if (typeOpt.isEmpty() || !typeOpt.get().value().supports(state)) continue;
                BlockEntity be = BlockEntity.createFromNbt(bePos, state, beTag, world.getRegistryManager());
                if (be != null) chunk.addBlockEntity(be);
            }
        }

        // Fill border chunks with empty sections so rendering & lighting settle cleanly
        for (int cx = center.x - radius - 1; cx <= center.x + radius + 1; cx++) {
            for (int cz = center.z - radius - 1; cz <= center.z + radius + 1; cz++) {
                ChunkPos pos = new ChunkPos(cx, cz);
                if (!filled.containsKey(pos)) {
                    ChunkSection[] empty = new ChunkSection[world.countVerticalSections()];
                    for (int s = 0; s < empty.length; s++) empty[s] = new ChunkSection(factory);
                    loadChunk(world, pos, empty);
                }
            }
        }

        for (int cx = center.x - radius - 1; cx <= center.x + radius + 1; cx++) {
            for (int cz = center.z - radius - 1; cz <= center.z + radius + 1; cz++) {
                ChunkPos pos = new ChunkPos(cx, cz);
                WorldChunk chunk = (WorldChunk) cache.getChunk(cx, cz, ChunkStatus.FULL, false);
                if (chunk == null) continue;
                int top = world.getDimension().hasSkyLight()
                    ? filled.getOrDefault(pos, world.getBottomSectionCoord() - 1)
                    : lightEngine.getTopY();
                for (int sy = top + 1; sy < lightEngine.getTopY(); sy++) {
                    lightEngine.enqueueSectionData(LightType.SKY, ChunkSectionPos.from(pos, sy), new ChunkNibbleArray(15));
                }
                lightEngine.setColumnEnabled(pos, true);
                ChunkSection[] secs = chunk.getSectionArray();
                for (int idx = 0; idx < secs.length; idx++) {
                    lightEngine.setSectionStatus(ChunkSectionPos.from(pos, world.sectionIndexToCoord(idx)), secs[idx].isEmpty());
                }
            }
        }
        lightEngine.doLightUpdates();
        notifySodiumChunks(world, center, radius);
        for (ChunkPos pos : filled.keySet()) {
            world.resetChunkColor(pos);
        }
        world.scheduleChunkRenders(
            center.x - radius,
            world.getBottomSectionCoord(),
            center.z - radius,
            center.x + radius,
            world.getTopSectionCoord() - 1,
            center.z + radius
        );
        MinecraftClient.getInstance().worldRenderer.scheduleTerrainUpdate();
    }

    private static void notifySodiumChunks(ClientWorld world, ChunkPos center, int radius) {
        try {
            Class<?> holderCls = Class.forName("net.caffeinemc.mods.sodium.client.render.chunk.map.ChunkTrackerHolder");
            var getMethod = holderCls.getMethod("get", ClientWorld.class);
            Object tracker = getMethod.invoke(null, world);
            if (tracker == null) return;
            Class<?> trackerCls = tracker.getClass();
            trackerCls.getMethod("updateMapCenter", int.class, int.class).invoke(tracker, center.x, center.z);
            trackerCls.getMethod("updateLoadDistance", int.class).invoke(tracker, Math.max(6, radius + 2));
            var onAdded = trackerCls.getMethod("onChunkStatusAdded", int.class, int.class, int.class);
            // FLAG_HAS_BLOCK_DATA (1) | FLAG_HAS_LIGHT_DATA (2) = 3
            for (int cx = center.x - radius - 1; cx <= center.x + radius + 1; cx++) {
                for (int cz = center.z - radius - 1; cz <= center.z + radius + 1; cz++) {
                    onAdded.invoke(tracker, cx, cz, 3);
                }
            }
            LOGGER.info("Notified Sodium ChunkTracker for lobby scene at ({}, {})", center.x, center.z);
        } catch (ClassNotFoundException ignored) {
            // Sodium not installed; vanilla WorldRenderer handles it
        } catch (Throwable t) {
            LOGGER.warn("Failed to notify Sodium ChunkTracker: {}", t.toString());
        }
    }

    private static WorldChunk loadChunk(ClientWorld world, ChunkPos pos, ChunkSection[] sections) {
        WorldChunk stub = new WorldChunk(
            world,
            pos,
            UpgradeData.NO_UPGRADE_DATA,
            new ChunkTickScheduler<>(),
            new ChunkTickScheduler<>(),
            0L,
            sections,
            null,
            null
        );
        Heightmap.populateHeightmaps(stub, ChunkStatus.FULL.getHeightmapTypes());
        ChunkData data = new ChunkData(stub);
        return world.getChunkManager().loadChunkFromPacket(
            pos.x,
            pos.z,
            data.getSectionsDataBuf(),
            data.getHeightmap(),
            data.getBlockEntities(pos.x, pos.z)
        );
    }

    private static ChunkNibbleArray readLight(NbtCompound section, String name) {
        Optional<byte[]> bytes = section.getByteArray(name);
        if (bytes.isPresent()) {
            return new ChunkNibbleArray(bytes.get().clone());
        }
        Optional<Byte> fill = section.getByte(name + "_fill");
        return fill.map(b -> new ChunkNibbleArray(b.intValue())).orElse(null);
    }

    private static NbtCompound sanitizeBiomes(NbtCompound biomes, RegistryWrapper.Impl<Biome> lookup) {
        NbtList palette = biomes.getListOrEmpty("palette");
        if (palette.isEmpty()) {
            NbtCompound fallback = new NbtCompound();
            NbtList list = new NbtList();
            list.add(NbtString.of(FALLBACK_BIOME));
            fallback.put("palette", list);
            return fallback;
        }
        NbtList fixed = new NbtList();
        boolean changed = false;
        for (int i = 0; i < palette.size(); i++) {
            String name = palette.getString(i, FALLBACK_BIOME);
            Identifier id = Identifier.tryParse(name);
            boolean known = id != null && lookup.getOptional(RegistryKey.of(RegistryKeys.BIOME, id)).isPresent();
            fixed.add(NbtString.of(known ? name : FALLBACK_BIOME));
            if (!known) changed = true;
        }
        if (!changed) return biomes;
        NbtCompound copy = biomes.copy();
        copy.put("palette", fixed);
        return copy;
    }

    private static PalettedContainer<BlockState> parseForeignBlocks(
        NbtCompound blocks,
        PalettedContainer<BlockState> target,
        RegistryEntryLookup<Block> lookup
    ) {
        NbtList entries = blocks.getListOrEmpty("palette");
        if (entries.isEmpty()) return target;
        List<BlockState> palette = new ArrayList<>(entries.size());
        for (int i = 0; i < entries.size(); i++) {
            palette.add(parseBlockState(entries.get(i), lookup));
        }
        BlockState first = palette.get(0);
        long[] data = blocks.getLongArray("data").orElse(null);
        PackedIntegerArray storage = null;
        if (data != null && data.length > 0 && palette.size() > 1) {
            int bits = Math.max(4, MathHelper.ceilLog2(palette.size()));
            for (int b = bits; b <= 64; b++) {
                int perLong = 64 / b;
                if (perLong > 0 && (SECTION_CELLS + perLong - 1) / perLong == data.length) {
                    storage = new PackedIntegerArray(b, SECTION_CELLS, data);
                    break;
                }
            }
        }
        for (int idx = 0; idx < SECTION_CELLS; idx++) {
            BlockState state = (storage != null) ? palette.get(storage.get(idx)) : first;
            target.set(idx & SECTION_AXIS, (idx >> (SECTION_SHIFT * 2)) & SECTION_AXIS, (idx >> SECTION_SHIFT) & SECTION_AXIS, state);
        }
        return target;
    }

    private static BlockState parseBlockState(NbtElement el, RegistryEntryLookup<Block> lookup) {
        String name = null;
        NbtCompound props = null;
        if (el instanceof NbtString str) {
            name = str.asString().orElse(null);
        } else if (el instanceof NbtCompound tag) {
            name = tag.getString("").orElse(null);
            if (name == null) name = tag.getString("id").orElse(null);
            if (name == null) name = tag.getString("Name").orElse(null);
            if (name == null) name = tag.getString("name").orElse(null);
            props = tag.getCompound("properties").orElse(tag.getCompound("Properties").orElse(null));
        }
        if (name == null) return Blocks.AIR.getDefaultState();
        Identifier id = Identifier.tryParse(name);
        if (id == null) return Blocks.AIR.getDefaultState();
        var blockEntry = lookup.getOptional(RegistryKey.of(RegistryKeys.BLOCK, id));
        if (blockEntry.isEmpty()) return Blocks.AIR.getDefaultState();
        BlockState state = blockEntry.get().value().getDefaultState();
        if (props != null) {
            StateManager<Block, BlockState> sm = state.getBlock().getStateManager();
            for (String key : props.getKeys()) {
                Property<?> prop = sm.getProperty(key);
                if (prop != null) {
                    state = withProperty(state, prop, props.getString(key, ""));
                }
            }
        }
        return state;
    }

    private static <T extends Comparable<T>> BlockState withProperty(BlockState state, Property<T> prop, String value) {
        return prop.parse(value).map(v -> state.with(prop, v)).orElse(state);
    }

    public static void onRenderHead() {
        if (!activeDesired || !isReady()) return;
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.world != null || swappedIn) return;
        if (mc.skipGameRender) return;
        if (!(mc.currentScreen instanceof dev.coconut.client.ui.CoconutTitleScreen)) return;

        // Smooth camera parallax + hover zoom + drag rotation
        float targetZoom = (avatarHovered || avatarDragging) ? 1.0f : 0.0f;
        smoothZoom += (targetZoom - smoothZoom) * 0.11f;
        smoothDragYaw += (targetDragYaw - smoothDragYaw) * 0.18f;

        float parallaxDamp = 1.0f - smoothZoom * 0.68f;
        float targetYaw = (cursorOffsetX * 5.5f * parallaxDamp) + (float) Math.sin(System.currentTimeMillis() / 3800.0) * 1.1f * parallaxDamp;
        float targetPitch = (cursorOffsetY * 3.2f * parallaxDamp) + (float) Math.cos(System.currentTimeMillis() / 4600.0) * 0.6f * parallaxDamp;
        smoothYawOffset += (targetYaw - smoothYawOffset) * 0.08f;
        smoothPitchOffset += (targetPitch - smoothPitchOffset) * 0.08f;

        Vec3d camPos = baseCamPos;
        if (avatar != null && smoothZoom > 0.001f) {
            Vec3d avatarAim = avatar.getEntityPos().add(0.0, 1.35, 0.0);
            camPos = baseCamPos.lerp(avatarAim, smoothZoom * 0.44);
        }

        float camYaw = baseCamYaw + smoothYawOffset;
        float camPitch = MathHelper.clamp(baseCamPitch + smoothPitchOffset, -45f, 45f);
        cameraRig.setPosition(camPos.x, camPos.y - cameraRig.getStandingEyeHeight(), camPos.z);
        cameraRig.lastX = cameraRig.getX();
        cameraRig.lastY = cameraRig.getY();
        cameraRig.lastZ = cameraRig.getZ();
        cameraRig.setYaw(camYaw);
        cameraRig.setPitch(camPitch);
        cameraRig.lastYaw = camYaw;
        cameraRig.lastPitch = camPitch;

        if (avatar != null) {
            float bodyYaw = baseAvatarYaw + smoothDragYaw + (avatarDragging ? 0f : smoothYawOffset * 0.25f);
            float lookYaw = baseAvatarYaw + smoothDragYaw + (avatarDragging ? 0f : smoothYawOffset * 0.65f);
            float lookPitch = smoothPitchOffset * 0.55f * parallaxDamp;
            avatar.setYaw(bodyYaw);
            avatar.setHeadYaw(lookYaw);
            avatar.setBodyYaw(bodyYaw);
            avatar.setPitch(lookPitch);
            avatar.lastYaw = avatar.getYaw();
            avatar.lastHeadYaw = avatar.getHeadYaw();
            avatar.lastBodyYaw = avatar.getBodyYaw();
            avatar.lastPitch = avatar.getPitch();
        }

        beginSwap(mc);
    }

    public static void onLevelRendered() {
        if (!swappedIn) return;
        endSwap();
    }

    public static void onClientTick() {
        if (!activeDesired || !isReady()) return;
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.world != null) return;
        if (mc.currentScreen instanceof net.minecraft.client.gui.screen.multiplayer.ConnectScreen) {
            stop();
            return;
        }
        if (!(mc.currentScreen instanceof dev.coconut.client.ui.CoconutTitleScreen)) return;
        beginSwap(mc);
        try {
            mc.gameRenderer.tick();
            sceneWorld.tickEntities();
            sceneWorld.tick(() -> true);
            sceneWorld.setTime(sceneTimeOfDay, sceneTimeOfDay, false);
            mc.worldRenderer.tick(mc.gameRenderer.getCamera());
            mc.particleManager.tick();
            spawnAmbientParticles();
        } catch (Throwable ignored) {
        } finally {
            endSwap();
        }
    }

    private static void spawnAmbientParticles() {
        if (sceneWorld == null || avatar == null) return;
        var rand = sceneWorld.getRandom();
        Vec3d center = avatar.getEntityPos();
        if ("snowy_village".equals(currentSceneId)) {
            for (int i = 0; i < 6; i++) {
                double x = center.x + (rand.nextDouble() - 0.5) * 26.0;
                double y = center.y + 4.0 + rand.nextDouble() * 10.0;
                double z = center.z + (rand.nextDouble() - 0.5) * 26.0;
                sceneWorld.addParticleClient(ParticleTypes.SNOWFLAKE, x, y, z, (rand.nextDouble() - 0.5) * 0.02, -0.04, (rand.nextDouble() - 0.5) * 0.02);
            }
        } else if ("cherry_grove".equals(currentSceneId)) {
            for (int i = 0; i < 3; i++) {
                double x = center.x + (rand.nextDouble() - 0.5) * 22.0;
                double y = center.y + 5.0 + rand.nextDouble() * 8.0;
                double z = center.z + (rand.nextDouble() - 0.5) * 22.0;
                sceneWorld.addParticleClient(ParticleTypes.CHERRY_LEAVES, x, y, z, 0.02, -0.03, 0.01);
            }
        } else if ("lush_cave".equals(currentSceneId)) {
            for (int i = 0; i < 4; i++) {
                double x = center.x + (rand.nextDouble() - 0.5) * 20.0;
                double y = center.y + 2.0 + rand.nextDouble() * 8.0;
                double z = center.z + (rand.nextDouble() - 0.5) * 20.0;
                sceneWorld.addParticleClient(ParticleTypes.SPORE_BLOSSOM_AIR, x, y, z, 0.0, -0.01, 0.0);
            }
        }
    }

    private static void beginSwap(MinecraftClient mc) {
        if (swappedIn || sceneWorld == null) return;
        savedWorld = mc.world;
        savedPlayer = mc.player;
        savedInteraction = mc.interactionManager;
        savedCamera = mc.getCameraEntity();
        savedPerspective = mc.options.getPerspective();
        savedHudHidden = mc.options.hudHidden;

        swappedIn = true;
        mc.world = sceneWorld;
        mc.player = cameraRig;
        mc.interactionManager = sceneInteraction;
        mc.setCameraEntity(cameraRig);
        mc.options.setPerspective(Perspective.FIRST_PERSON);
        mc.options.hudHidden = false;
        mc.gameRenderer.setBlockOutlineEnabled(false);
    }

    private static void endSwap() {
        if (!swappedIn) return;
        swappedIn = false;
        MinecraftClient mc = MinecraftClient.getInstance();
        mc.gameRenderer.setBlockOutlineEnabled(true);
        mc.world = savedWorld;
        mc.player = savedPlayer;
        mc.interactionManager = savedInteraction;
        mc.setCameraEntity(savedCamera);
        if (savedPerspective != null) {
            mc.options.setPerspective(savedPerspective);
        }
        mc.options.hudHidden = savedHudHidden;
        savedWorld = null;
        savedPlayer = null;
        savedInteraction = null;
        savedCamera = null;
        savedPerspective = null;
    }

    private record SectionLight(int y, ChunkNibbleArray block, ChunkNibbleArray sky) {}

    private static final class LobbyAvatarEntity extends OtherClientPlayerEntity {
        private static volatile SkinTextures cachedSkin;
        private static volatile String cachedSkinName;
        private volatile SkinTextures resolvedSkin;

        LobbyAvatarEntity(ClientWorld world, GameProfile profile, MinecraftClient mc) {
            super(world, profile);
            if (cachedSkin != null && profile.name() != null && profile.name().equalsIgnoreCase(cachedSkinName)) {
                this.resolvedSkin = cachedSkin;
                return;
            }
            this.resolvedSkin = DefaultSkinHelper.getSkinTextures(profile.id());
            mc.getSkinProvider().fetchSkinTextures(profile).thenAccept(opt -> opt.ifPresent(st -> {
                this.resolvedSkin = st;
                cachedSkin = st;
                cachedSkinName = profile.name();
            }));
            // Directly fetch Mojang sessionserver profile + skin PNG so custom skins always load
            java.util.concurrent.CompletableFuture.runAsync(() -> {
                try {
                    String rawUuid = profile.id().toString().replace("-", "");
                    var http = java.net.http.HttpClient.newBuilder()
                        .followRedirects(java.net.http.HttpClient.Redirect.NORMAL)
                        .build();
                    var profReq = java.net.http.HttpRequest.newBuilder(
                        java.net.URI.create("https://sessionserver.mojang.com/session/minecraft/profile/" + rawUuid)
                    ).GET().build();
                    var profResp = http.send(profReq, java.net.http.HttpResponse.BodyHandlers.ofString());
                    if (profResp.statusCode() != 200 && profile.name() != null && !profile.name().isEmpty()) {
                        // Fallback: resolve real Mojang UUID by username (handles offline-UUID launches too)
                        var nameReq = java.net.http.HttpRequest.newBuilder(
                            java.net.URI.create("https://api.mojang.com/users/profiles/minecraft/" + java.net.URLEncoder.encode(profile.name(), java.nio.charset.StandardCharsets.UTF_8))
                        ).GET().build();
                        var nameResp = http.send(nameReq, java.net.http.HttpResponse.BodyHandlers.ofString());
                        if (nameResp.statusCode() == 200) {
                            var nameObj = com.google.gson.JsonParser.parseString(nameResp.body()).getAsJsonObject();
                            if (nameObj.has("id")) {
                                rawUuid = nameObj.get("id").getAsString();
                                profReq = java.net.http.HttpRequest.newBuilder(
                                    java.net.URI.create("https://sessionserver.mojang.com/session/minecraft/profile/" + rawUuid)
                                ).GET().build();
                                profResp = http.send(profReq, java.net.http.HttpResponse.BodyHandlers.ofString());
                            }
                        }
                    }
                    if (profResp.statusCode() != 200) {
                        LOGGER.warn("LobbyAvatar profile HTTP {} for {} ({})", profResp.statusCode(), profile.name(), rawUuid);
                        return;
                    }
                    var root = com.google.gson.JsonParser.parseString(profResp.body()).getAsJsonObject();
                    var props = root.getAsJsonArray("properties");
                    if (props == null) return;
                    String b64 = null;
                    for (var el : props) {
                        var obj = el.getAsJsonObject();
                        if ("textures".equals(obj.get("name").getAsString())) {
                            b64 = obj.get("value").getAsString();
                            break;
                        }
                    }
                    if (b64 == null) return;
                    String decoded = new String(java.util.Base64.getDecoder().decode(b64), java.nio.charset.StandardCharsets.UTF_8);
                    var texRoot = com.google.gson.JsonParser.parseString(decoded).getAsJsonObject();
                    var texturesObj = texRoot.getAsJsonObject("textures");
                    if (texturesObj == null || !texturesObj.has("SKIN")) return;
                    var skinObj = texturesObj.getAsJsonObject("SKIN");
                    String skinUrl = skinObj.get("url").getAsString().replace("http://", "https://");
                    boolean slim = skinObj.has("metadata")
                        && skinObj.getAsJsonObject("metadata").has("model")
                        && "slim".equals(skinObj.getAsJsonObject("metadata").get("model").getAsString());

                    var imgReq = java.net.http.HttpRequest.newBuilder(java.net.URI.create(skinUrl)).GET().build();
                    var imgResp = http.send(imgReq, java.net.http.HttpResponse.BodyHandlers.ofByteArray());
                    if (imgResp.statusCode() != 200) {
                        LOGGER.warn("LobbyAvatar skin PNG HTTP {} from {}", imgResp.statusCode(), skinUrl);
                        return;
                    }
                    byte[] pngBytes = imgResp.body();
                    final String skinUuid = rawUuid;
                    mc.execute(() -> {
                        try (var bis = new java.io.ByteArrayInputStream(pngBytes)) {
                            NativeImage img = NativeImage.read(bis);
                            String texName = "lobby_skin_" + skinUuid;
                            Identifier texId = Identifier.of("coconut-client", "dynamic/" + texName);
                            mc.getTextureManager().registerTexture(texId, new NativeImageBackedTexture(() -> texName, img));
                            this.resolvedSkin = SkinTextures.create(
                                new AssetInfo.TextureAssetInfo(texId, texId),
                                null,
                                null,
                                slim ? PlayerSkinType.SLIM : PlayerSkinType.WIDE
                            );
                            cachedSkin = this.resolvedSkin;
                            cachedSkinName = profile.name();
                            LOGGER.info("Loaded real Mojang skin for {} (slim={})", profile.name(), slim);
                        } catch (Throwable t) {
                            LOGGER.warn("LobbyAvatar texture register failed", t);
                        }
                    });
                } catch (Throwable t) {
                    LOGGER.warn("LobbyAvatar skin fetch failed", t);
                }
            });
        }

        @Override
        public SkinTextures getSkin() {
            return resolvedSkin;
        }

        @Override
        public boolean isModelPartVisible(PlayerModelPart part) {
            return true;
        }
    }
}
