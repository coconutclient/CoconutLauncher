package dev.coconut.api.module;

public enum ModuleCategory {
    MOVEMENT("Movement"),
    RENDER("Render"),
    HUD("HUD"),
    UTILITY("Utility");

    private final String label;

    ModuleCategory(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}
