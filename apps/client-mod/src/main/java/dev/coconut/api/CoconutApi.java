package dev.coconut.api;

import dev.coconut.api.event.EventBus;
import dev.coconut.api.hud.HudElement;
import dev.coconut.api.module.CoconutModule;

import java.util.Collections;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

public class CoconutApi {
    private static final CoconutApi INSTANCE = new CoconutApi();

    private final EventBus eventBus = new EventBus();
    private final List<CoconutModule> modules = new CopyOnWriteArrayList<>();
    private final List<HudElement> hudElements = new CopyOnWriteArrayList<>();

    public static CoconutApi getInstance() {
        return INSTANCE;
    }

    public void registerModule(CoconutModule module) {
        modules.add(module);
    }

    public void registerHudElement(HudElement element) {
        hudElements.add(element);
    }

    public List<CoconutModule> getModules() {
        return Collections.unmodifiableList(modules);
    }

    public List<HudElement> getHudElements() {
        return Collections.unmodifiableList(hudElements);
    }

    public EventBus getEventBus() {
        return eventBus;
    }
}
