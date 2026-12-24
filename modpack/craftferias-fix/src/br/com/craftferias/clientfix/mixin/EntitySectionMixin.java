package br.com.craftferias.clientfix.mixin;

import net.minecraft.util.ClassInstanceMultiMap;
import net.minecraft.world.level.entity.EntityAccess;
import net.minecraft.world.level.entity.EntitySection;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/**
 * Serializes mutations to EntitySection's backing ClassInstanceMultiMap against
 * EntitySection snapshot reads so background threads cannot race with chunk unload.
 */
@Mixin(value = EntitySection.class, remap = false)
public class EntitySectionMixin<T extends EntityAccess> {
    @Redirect(
        method = "m_188346_",
        at = @At(
            value = "INVOKE",
            target = "Lnet/minecraft/util/ClassInstanceMultiMap;add(Ljava/lang/Object;)Z"
        ),
        remap = false
    )
    private boolean craftferias$syncAdd(ClassInstanceMultiMap<T> map, Object entity) {
        synchronized (this) {
            @SuppressWarnings("unchecked")
            T typed = (T) entity;
            return map.add(typed);
        }
    }

    @Redirect(
        method = "m_188355_",
        at = @At(
            value = "INVOKE",
            target = "Lnet/minecraft/util/ClassInstanceMultiMap;remove(Ljava/lang/Object;)Z"
        ),
        remap = false
    )
    private boolean craftferias$syncRemove(ClassInstanceMultiMap<T> map, Object entity) {
        synchronized (this) {
            return map.remove(entity);
        }
    }
}
