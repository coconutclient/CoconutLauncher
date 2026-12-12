package dev.coconut.client.social;

import dev.coconut.client.lobby.CoconutLobbyScene;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.entity.state.PlayerEntityRenderState;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Tracks players currently using Coconut Client so the nametag badge
 * renders next to their name both in the 3D lobby and on multiplayer servers.
 */
public final class CoconutUserRegistry {
    private static final Set<String> KNOWN_NAMES = ConcurrentHashMap.newKeySet();

    private CoconutUserRegistry() {}

    public static void registerCoconutPlayer(String username) {
        if (username != null && !username.isBlank()) {
            KNOWN_NAMES.add(username.trim().toLowerCase());
        }
    }

    public static boolean isCoconutUser(PlayerEntityRenderState state) {
        if (state == null) return false;
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc != null && mc.player != null && state.id == mc.player.getId()) {
            return true;
        }
        if (CoconutLobbyScene.isSwappedIn()) {
            return true;
        }
        if (state.playerName != null) {
            String raw = state.playerName.getString().trim().toLowerCase();
            if (KNOWN_NAMES.contains(raw)) return true;
        }
        return false;
    }
}
