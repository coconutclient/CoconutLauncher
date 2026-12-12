package dev.coconut.api;

/**
 * Entrypoint interface for external mods/addons.
 * Register in fabric.mod.json under "entrypoints": { "coconut-addon": ["..."] }.
 */
public interface CoconutAddon {
    String getAddonId();

    void onInitialize(CoconutApi api);
}
