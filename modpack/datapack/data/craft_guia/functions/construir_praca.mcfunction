execute in minecraft:overworld run forceload add -16 16 16 48
execute in minecraft:overworld run fill -4 71 28 4 77 36 minecraft:air
execute in minecraft:overworld run fill -4 63 28 4 69 36 minecraft:stone_bricks
execute in minecraft:overworld run fill -4 70 28 4 70 36 minecraft:stone_bricks
execute in minecraft:overworld run fill -3 70 29 3 70 35 minecraft:polished_andesite
execute in minecraft:overworld run fill -3 70 32 3 70 32 minecraft:oak_planks
execute in minecraft:overworld run fill 0 70 29 0 70 35 minecraft:oak_planks
execute in minecraft:overworld run setblock 0 70 32 minecraft:chiseled_stone_bricks
execute in minecraft:overworld run fill -5 70 31 -5 70 33 minecraft:stone_brick_stairs[facing=east]
execute in minecraft:overworld run fill -5 71 31 -5 73 33 minecraft:air
execute in minecraft:overworld run fill 5 70 31 5 70 33 minecraft:stone_brick_stairs[facing=west]
execute in minecraft:overworld run fill 5 71 31 5 73 33 minecraft:air
execute in minecraft:overworld run fill -1 70 37 1 70 37 minecraft:stone_brick_stairs[facing=north]
execute in minecraft:overworld run fill -1 71 37 1 73 37 minecraft:air
execute in minecraft:overworld run fill -4 71 28 -4 73 28 minecraft:stripped_oak_log
execute in minecraft:overworld run fill 4 71 28 4 73 28 minecraft:stripped_oak_log
execute in minecraft:overworld run fill -4 71 36 -4 73 36 minecraft:stripped_oak_log
execute in minecraft:overworld run fill 4 71 36 4 73 36 minecraft:stripped_oak_log
execute in minecraft:overworld run setblock -4 74 28 minecraft:oak_slab[type=bottom]
execute in minecraft:overworld run setblock 4 74 28 minecraft:oak_slab[type=bottom]
execute in minecraft:overworld run setblock -4 74 36 minecraft:oak_slab[type=bottom]
execute in minecraft:overworld run setblock 4 74 36 minecraft:oak_slab[type=bottom]
execute in minecraft:overworld run fill -3 71 28 -2 71 28 minecraft:oak_fence
execute in minecraft:overworld run fill 2 71 28 3 71 28 minecraft:oak_fence
execute in minecraft:overworld run fill -3 71 36 -2 71 36 minecraft:oak_fence
execute in minecraft:overworld run fill 2 71 36 3 71 36 minecraft:oak_fence
execute in minecraft:overworld run fill -4 71 29 -4 71 30 minecraft:oak_fence
execute in minecraft:overworld run fill -4 71 34 -4 71 35 minecraft:oak_fence
execute in minecraft:overworld run fill 4 71 29 4 71 30 minecraft:oak_fence
execute in minecraft:overworld run fill 4 71 34 4 71 35 minecraft:oak_fence
execute in minecraft:overworld run setblock -3 71 29 minecraft:oak_fence
execute in minecraft:overworld run setblock -3 72 29 minecraft:lantern
execute in minecraft:overworld run setblock 3 71 29 minecraft:oak_fence
execute in minecraft:overworld run setblock 3 72 29 minecraft:lantern
execute in minecraft:overworld run setblock -3 71 35 minecraft:oak_fence
execute in minecraft:overworld run setblock -3 72 35 minecraft:lantern
execute in minecraft:overworld run setblock 3 71 35 minecraft:oak_fence
execute in minecraft:overworld run setblock 3 72 35 minecraft:lantern
execute in minecraft:overworld run fill -1 71 28 1 72 28 minecraft:oak_planks
execute in minecraft:overworld run setblock -1 73 28 minecraft:oak_slab[type=bottom]
execute in minecraft:overworld run setblock 0 73 28 minecraft:oak_slab[type=bottom]
execute in minecraft:overworld run setblock 1 73 28 minecraft:oak_slab[type=bottom]
execute in minecraft:overworld run setblock -2 71 35 minecraft:oak_stairs[facing=south]
execute in minecraft:overworld run setblock 2 71 35 minecraft:oak_stairs[facing=south]
execute in minecraft:overworld run setblock -3 71 34 minecraft:crafting_table
execute in minecraft:overworld run setblock 3 71 34 minecraft:campfire[lit=true]
execute in minecraft:overworld run setblock 0 71 29 minecraft:chest[facing=south]{CustomName:'{"text":"Bau Comunitario"}',Items:[{Slot:0b,id:"minecraft:bread",Count:32b},{Slot:1b,id:"minecraft:cooked_beef",Count:16b},{Slot:2b,id:"minecraft:torch",Count:64b},{Slot:3b,id:"minecraft:oak_boat",Count:4b},{Slot:4b,id:"minecraft:white_bed",Count:4b},{Slot:5b,id:"minecraft:stone_pickaxe",Count:1b},{Slot:6b,id:"minecraft:stone_axe",Count:1b},{Slot:7b,id:"camera:camera",Count:2b}]}
execute in minecraft:overworld run setblock -1 72 29 minecraft:oak_wall_sign[facing=south]{front_text:{has_glowing_text:1b,color:"black",messages:['{"text":"CRAFT DAS FERIAS","bold":true,"color":"dark_green"}','{"text":"Guia: /trigger guia"}','{"text":"Voz: V | /skin set"}','{"text":"TP: /tpa e /home"}']}}
execute in minecraft:overworld run setblock 0 72 29 minecraft:oak_wall_sign[facing=south]{front_text:{has_glowing_text:1b,color:"black",messages:['{"text":"== METAS SERVER ==","bold":true,"color":"gold"}','{"text":"1. Boss Cataclysm"}','{"text":"2. Twilight Forest"}','{"text":"3. Mowzie\\u0027s Mobs"}']}}
execute in minecraft:overworld run setblock 1 72 29 minecraft:oak_wall_sign[facing=south]{front_text:{has_glowing_text:1b,color:"black",messages:['{"text":"== META FINAL ==","bold":true,"color":"dark_purple"}','{"text":"- Allthemodium"}','{"text":"- Primeira ATM Star"}','{"text":"<- Waystone | Treino ->"}']}}
execute in minecraft:overworld run setblock -2 71 30 waystones:waystone[facing=south,half=lower]
execute in minecraft:overworld run setblock -2 72 30 waystones:waystone[facing=south,half=upper]
execute in minecraft:overworld run kill @e[type=dummmmmmy:target_dummy,tag=craft_praca_dummy]
execute in minecraft:overworld run summon dummmmmmy:target_dummy 2.5 71 30.5 {Tags:["craft_praca_dummy"],PersistenceRequired:1b,CustomName:'{"text":"Boneco de Treino"}',CustomNameVisible:1b,Rotation:[0.0f,0.0f]}
execute in minecraft:overworld run setworldspawn 0 71 32
execute in minecraft:overworld run gamerule spawnRadius 2
execute in minecraft:overworld run forceload remove -16 16 16 48
execute in minecraft:overworld run tellraw @a [{"text":"[Craft das Ferias] ","color":"gold","bold":true},{"text":"Praca de Spawn construida em (0, 71, 32)!","color":"green"}]
