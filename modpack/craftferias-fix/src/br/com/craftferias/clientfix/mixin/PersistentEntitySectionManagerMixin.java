package br.com.craftferias.clientfix.mixin;

import java.util.ArrayList;
import java.util.ConcurrentModificationException;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import net.minecraft.world.level.entity.EntityAccess;
import net.minecraft.world.level.entity.EntitySection;
import net.minecraft.world.level.entity.PersistentEntitySectionManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/**
 * Snapshots EntitySection.getEntities() during PersistentEntitySectionManager.updateChunkStatus
 * (m_157543_) so re-entrant entity removal, movement, or spawning inside stopTracking/stopTicking
 * callbacks cannot trigger ArrayList$Itr ConcurrentModificationException.
 */
@Mixin(value = PersistentEntitySectionManager.class, remap = false)
public class PersistentEntitySectionManagerMixin {
    @Redirect(
        method = "m_157543_",
        at = @At(
            value = "INVOKE",
            target = "Lnet/minecraft/world/level/entity/EntitySection;m_156845_()Ljava/util/stream/Stream;"
        ),
        remap = false
    )
    private <T extends EntityAccess> Stream<T> craftferias$snapshotSectionEntities(EntitySection<T> section) {
        ConcurrentModificationException last = null;
        for (int attempt = 0; attempt < 4; attempt++) {
            try {
                synchronized (section) {
                    List<T> copy = section.m_156845_().collect(Collectors.toCollection(ArrayList::new));
                    return copy.stream();
                }
            } catch (ConcurrentModificationException ex) {
                last = ex;
            }
        }
        throw last;
    }
}
