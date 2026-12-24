package br.com.craftferias.clientfix.mixin;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import net.minecraft.server.level.ChunkHolder;
import net.minecraft.server.level.DistanceManager;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Mutable;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Prevents ConcurrentModificationException in DistanceManager.runAllUpdates (m_140805_)
 * by backing chunksToUpdateFutures with a concurrent set and draining updates via a
 * snapshot so re-entrant or off-thread ticket changes never break iteration or get wiped.
 */
@Mixin(value = DistanceManager.class, remap = false)
public class DistanceManagerMixin {
    @Shadow
    @Final
    @Mutable
    Set<ChunkHolder> f_140765_;

    @Inject(method = "<init>", at = @At("TAIL"), remap = false)
    private void craftferias$useConcurrentUpdateSet(CallbackInfo ci) {
        this.f_140765_ = ConcurrentHashMap.newKeySet();
    }

    @Redirect(
        method = "m_140805_",
        at = @At(
            value = "INVOKE",
            target = "Ljava/util/Set;forEach(Ljava/util/function/Consumer;)V"
        ),
        remap = false
    )
    private void craftferias$drainUpdatesViaSnapshot(Set<ChunkHolder> set, Consumer<? super ChunkHolder> action) {
        List<ChunkHolder> snapshot = new ArrayList<>(set);
        set.removeAll(snapshot);
        snapshot.forEach(action);
    }

    @Redirect(
        method = "m_140805_",
        at = @At(
            value = "INVOKE",
            target = "Ljava/util/Set;clear()V"
        ),
        remap = false
    )
    private void craftferias$skipPostClear(Set<ChunkHolder> set) {
        // Snapshot entries were already removed before iteration so newly queued
        // ChunkHolders from re-entrant callbacks are preserved for the next tick.
    }
}
