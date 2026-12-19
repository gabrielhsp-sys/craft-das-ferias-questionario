execute as @a[tag=!craft_guia_v1] run function craft_guia:dar_primeira_vez
execute as @a[scores={guia=1..}] run function craft_guia:dar_trigger
