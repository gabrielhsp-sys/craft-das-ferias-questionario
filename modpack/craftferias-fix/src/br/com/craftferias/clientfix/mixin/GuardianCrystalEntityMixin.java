package br.com.craftferias.clientfix.mixin;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.List;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraftforge.common.util.FakePlayer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Credits FTB Quests KillTasks targeting draconicevolution:guardian_crystal
 * when a Chaos Crystal is destroyed by a player. GuardianCrystalEntity extends
 * Entity rather than LivingEntity, so Forge/Architectury LIVING_DEATH never fires.
 */
@Pseudo
@Mixin(targets = "com.brandon3055.draconicevolution.entity.GuardianCrystalEntity", remap = false)
public class GuardianCrystalEntityMixin {
    @Unique
    private static final ResourceLocation CRAFTFERIAS$CRYSTAL_ID =
        new ResourceLocation("draconicevolution", "guardian_crystal");

    @Unique
    private static boolean craftferias$lookupDone;
    @Unique
    private static Field craftferias$serverQuestFileInstance;
    @Unique
    private static Class<?> craftferias$killTaskClass;
    @Unique
    private static Field craftferias$killTaskEntityField;
    @Unique
    private static Method craftferias$collectMethod;
    @Unique
    private static Method craftferias$getTeamDataMethod;
    @Unique
    private static Method craftferias$getProgressMethod;
    @Unique
    private static Method craftferias$canStartTasksMethod;
    @Unique
    private static Method craftferias$addProgressMethod;
    @Unique
    private static Method craftferias$getQuestMethod;
    @Unique
    private static Method craftferias$getMaxProgressMethod;

    @Inject(
        method = "onCrystalAttacked(Lnet/minecraft/world/damagesource/DamageSource;FZ)V",
        at = @At("HEAD"),
        remap = false
    )
    private void craftferias$creditChaosCrystalKill(DamageSource source, float damage, boolean destroyed, CallbackInfo ci) {
        if (!destroyed || source == null) {
            return;
        }
        Entity attacker = source.m_7639_();
        if (attacker == null) {
            attacker = source.m_7640_();
        }
        if (!(attacker instanceof ServerPlayer player) || attacker instanceof FakePlayer) {
            return;
        }
        if (player.m_9236_().f_46443_) {
            return;
        }
        craftferias$creditPlayer(player);
    }

    @Unique
    private static void craftferias$creditPlayer(ServerPlayer player) {
        try {
            if (!craftferias$initReflection()) {
                return;
            }
            Object serverQuestFile = craftferias$serverQuestFileInstance.get(null);
            if (serverQuestFile == null) {
                return;
            }
            @SuppressWarnings("unchecked")
            List<?> killTasks = (List<?>) craftferias$collectMethod.invoke(serverQuestFile, craftferias$killTaskClass);
            if (killTasks == null || killTasks.isEmpty()) {
                return;
            }
            Object teamData = craftferias$getTeamDataMethod.invoke(serverQuestFile, player);
            if (teamData == null) {
                return;
            }
            for (Object task : killTasks) {
                Object entityId = craftferias$killTaskEntityField.get(task);
                if (!CRAFTFERIAS$CRYSTAL_ID.equals(entityId)) {
                    continue;
                }
                long progress = ((Long) craftferias$getProgressMethod.invoke(teamData, task)).longValue();
                long maxProgress = ((Long) craftferias$getMaxProgressMethod.invoke(task)).longValue();
                if (progress < maxProgress) {
                    Object quest = craftferias$getQuestMethod.invoke(task);
                    if (Boolean.TRUE.equals(craftferias$canStartTasksMethod.invoke(teamData, quest))) {
                        craftferias$addProgressMethod.invoke(teamData, task, Long.valueOf(1L));
                    }
                }
            }
        } catch (Throwable ignored) {
            // Never crash crystal destruction if FTB Quests API is absent or changed.
        }
    }

    @Unique
    private static boolean craftferias$initReflection() {
        if (craftferias$lookupDone) {
            return craftferias$addProgressMethod != null;
        }
        craftferias$lookupDone = true;
        try {
            Class<?> serverFileCls = Class.forName("dev.ftb.mods.ftbquests.quest.ServerQuestFile");
            Class<?> baseFileCls = Class.forName("dev.ftb.mods.ftbquests.quest.BaseQuestFile");
            Class<?> teamDataCls = Class.forName("dev.ftb.mods.ftbquests.quest.TeamData");
            Class<?> taskCls = Class.forName("dev.ftb.mods.ftbquests.quest.task.Task");
            Class<?> questCls = Class.forName("dev.ftb.mods.ftbquests.quest.Quest");
            Class<?> killTaskCls = Class.forName("dev.ftb.mods.ftbquests.quest.task.KillTask");

            Field instField = serverFileCls.getField("INSTANCE");
            Field entityField = killTaskCls.getDeclaredField("entity");
            entityField.setAccessible(true);

            craftferias$serverQuestFileInstance = instField;
            craftferias$killTaskClass = killTaskCls;
            craftferias$killTaskEntityField = entityField;
            craftferias$collectMethod = baseFileCls.getMethod("collect", Class.class);
            craftferias$getTeamDataMethod = baseFileCls.getMethod("getOrCreateTeamData", Entity.class);
            craftferias$getProgressMethod = teamDataCls.getMethod("getProgress", taskCls);
            craftferias$canStartTasksMethod = teamDataCls.getMethod("canStartTasks", questCls);
            craftferias$addProgressMethod = teamDataCls.getMethod("addProgress", taskCls, long.class);
            craftferias$getQuestMethod = taskCls.getMethod("getQuest");
            craftferias$getMaxProgressMethod = taskCls.getMethod("getMaxProgress");
            return true;
        } catch (Throwable ignored) {
            craftferias$addProgressMethod = null;
            return false;
        }
    }
}
