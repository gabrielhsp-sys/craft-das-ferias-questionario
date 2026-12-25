package br.com.craftferias.clientfix.mixin;

import dev.ftb.mods.ftbteams.api.client.KnownClientPlayer;
import dev.ftb.mods.ftbteams.data.ClientTeamManagerImpl;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import net.minecraft.client.Minecraft;
import net.minecraft.client.User;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * Resolves selfKnownPlayer on online-mode=false servers when a player logs in
 * with a Microsoft/Mojang account (v4 client UUID) while the server assigns an
 * offline v3 UUID (OfflinePlayer:<nick>). Without this, FTB Teams displays
 * "Team data has not been received from the server!" and hides Invite / Allies buttons.
 */
@Mixin(value = ClientTeamManagerImpl.class, remap = false)
public class ClientTeamManagerImplMixin {
    @Shadow
    @Final
    private Map<UUID, KnownClientPlayer> knownPlayers;

    @Shadow
    private KnownClientPlayer selfKnownPlayer;

    @Inject(method = "initSelfDetails(Ljava/util/UUID;)V", at = @At("TAIL"), remap = false)
    private void craftferias$resolveOfflineServerPlayer(UUID selfTeamID, CallbackInfo ci) {
        if (this.selfKnownPlayer != null || this.knownPlayers == null || this.knownPlayers.isEmpty()) {
            return;
        }
        KnownClientPlayer resolved = craftferias$findLocalPlayer();
        if (resolved != null) {
            this.selfKnownPlayer = resolved;
        }
    }

    @Inject(method = "getKnownPlayer(Ljava/util/UUID;)Ljava/util/Optional;", at = @At("RETURN"), cancellable = true, remap = false)
    private void craftferias$fallbackSelfKnownPlayer(UUID id, CallbackInfoReturnable<Optional<KnownClientPlayer>> cir) {
        if (cir.getReturnValue().isEmpty() && this.selfKnownPlayer != null && id != null) {
            User user = Minecraft.m_91087_().m_91094_();
            if (user != null && id.equals(user.m_92548_().getId())) {
                cir.setReturnValue(Optional.of(this.selfKnownPlayer));
            }
        }
    }

    @Unique
    private KnownClientPlayer craftferias$findLocalPlayer() {
        Minecraft mc = Minecraft.m_91087_();
        if (mc.f_91074_ != null) {
            KnownClientPlayer byServerUuid = this.knownPlayers.get(mc.f_91074_.m_20148_());
            if (byServerUuid != null) {
                return byServerUuid;
            }
        }
        User user = mc.m_91094_();
        String username = user != null ? user.m_92546_() : null;
        if (username != null && !username.isEmpty()) {
            for (KnownClientPlayer candidate : this.knownPlayers.values()) {
                if (candidate != null && username.equalsIgnoreCase(candidate.name())) {
                    return candidate;
                }
            }
        }
        return null;
    }
}
