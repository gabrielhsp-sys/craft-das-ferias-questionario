package br.com.craftferias.clientfix.mixin;

import com.mojang.blaze3d.shaders.Uniform;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Makes Uniform.close() idempotent so mods that look up an existing uniform
 * via ShaderInstance.getUniform() and close it manually before super.close()
 * (such as Mahou Tsukai's ClipShaderInstance) cannot double-free native
 * MemoryUtil buffers (0xC0000374 / jemalloc crash on reload or quit).
 */
@Mixin(value = Uniform.class, remap = false)
public class UniformMixin {
    @Unique
    private boolean craftferias$closed;

    @Inject(method = "close", at = @At("HEAD"), cancellable = true, remap = false)
    private void craftferias$preventDoubleClose(CallbackInfo ci) {
        if (this.craftferias$closed) {
            ci.cancel();
            return;
        }
        this.craftferias$closed = true;
    }
}
