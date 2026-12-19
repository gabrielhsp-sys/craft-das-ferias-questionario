execute in minecraft:overworld run forceload add -16 16 16 48
execute in minecraft:overworld run kill @e[type=dummmmmmy:target_dummy,tag=craft_praca_dummy]
execute in minecraft:overworld run fill -5 71 27 5 77 37 minecraft:air
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:stone_bricks
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:polished_andesite
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:oak_planks
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:chiseled_stone_bricks
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:stone_brick_stairs
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:stripped_oak_log
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:oak_slab
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:oak_fence
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:lantern
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:oak_stairs
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:crafting_table
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:campfire
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:chest
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace minecraft:oak_wall_sign
execute in minecraft:overworld run fill -5 63 27 5 70 37 minecraft:air replace waystones:waystone
execute in minecraft:overworld run forceload remove -16 16 16 48
execute in minecraft:overworld run tellraw @a [{"text":"[Craft das Ferias] ","color":"gold","bold":true},{"text":"Praca antiga em (0, 71, 32) removida.","color":"yellow"}]
