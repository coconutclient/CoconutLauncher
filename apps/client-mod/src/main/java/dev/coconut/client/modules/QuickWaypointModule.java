package dev.coconut.client.modules;

import dev.coconut.api.module.CoconutModule;
import dev.coconut.api.module.ModuleCategory;
import net.minecraft.client.MinecraftClient;

public class QuickWaypointModule extends CoconutModule {
    private int wpX;
    private int wpY;
    private int wpZ;
    private boolean hasWaypoint = false;

    public QuickWaypointModule() {
        super("waypoint", "Quick Waypoint", ModuleCategory.UTILITY);
    }

    @Override
    protected void onEnable() {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (mc.player != null) {
            wpX = mc.player.getBlockX();
            wpY = mc.player.getBlockY();
            wpZ = mc.player.getBlockZ();
            hasWaypoint = true;
        }
    }

    @Override
    protected void onDisable() {
        hasWaypoint = false;
    }

    public boolean hasWaypoint() {
        return hasWaypoint;
    }

    public int getWpX() { return wpX; }
    public int getWpY() { return wpY; }
    public int getWpZ() { return wpZ; }
}
