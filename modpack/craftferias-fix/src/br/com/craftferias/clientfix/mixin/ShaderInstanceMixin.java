package br.com.craftferias.clientfix.mixin;

import net.minecraft.client.renderer.ShaderInstance;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Makes ShaderInstance.close() idempotent so repeated closes cannot release
 * uniforms or OpenGL shader program handles more than once.
 */
@Mixin(value = ShaderInstance.class, remap = false)
public class ShaderInstanceMixin {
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
