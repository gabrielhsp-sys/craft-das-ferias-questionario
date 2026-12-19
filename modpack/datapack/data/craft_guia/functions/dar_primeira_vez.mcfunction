tag @s add craft_guia_v1
scoreboard players enable @s guia
function craft_guia:entregar_livro
tellraw @s ["",{"text":"[Craft das Ferias] ","color":"gold","bold":true},{"text":"Voce recebeu o ","color":"gray"},{"text":"Guia do Servidor","color":"green","bold":true},{"text":"! Se perder, digite ","color":"gray"},{"text":"/trigger guia","color":"aqua","underlined":true,"clickEvent":{"action":"suggest_command","value":"/trigger guia"},"hoverEvent":{"action":"show_text","contents":"Clique para preencher /trigger guia"}},{"text":" no chat.","color":"gray"}]
