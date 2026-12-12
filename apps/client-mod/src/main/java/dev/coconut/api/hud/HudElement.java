package dev.coconut.api.hud;

import net.minecraft.client.gui.DrawContext;

public abstract class HudElement {
    private final String id;
    private final String name;
    private int x;
    private int y;
    private boolean enabled = true;

    protected HudElement(String id, String name, int defaultX, int defaultY) {
        this.id = id;
        this.name = name;
        this.x = defaultX;
        this.y = defaultY;
    }

    public abstract void render(DrawContext context);

    public String getId() { return id; }
    public String getName() { return name; }
    public int getX() { return x; }
    public int getY() { return y; }
    public void setPosition(int x, int y) { this.x = x; this.y = y; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
}
