# Bingo Musical

## Jugar

**https://tabutaje.github.io/bingo-musical/**

1. Abre esa dirección en el aparato que va a presentar (móvil, tablet u ordenador) y conéctalo al altavoz por Bluetooth. Pulsa **Probar sonido**.
2. Elige décadas, idioma y duración, y pulsa **Crear partida**.
3. Reparte los cartones con el código QR, enviando el enlace o en papel con **Imprimir** (cuatro cartones por folio A4, para cortar). Los jugadores solo necesitan internet.
4. Pulsa **Empezar**. Cuando alguien cante línea o bingo, pulsa **Comprobar** y escribe su número.

**Jugadores:** quien presenta puede llevar la lista de quién tiene cada cartón. Se apuntan los números a mano (en papel o en el móvil) o se le da a cada jugador su cartón con **Dar cartón con QR**, que queda apuntado solo. La lista dice cuánto le falta a cada uno y, tocando un cartón, se comprueba. Con el QR general de **Repartir** no se apuntan solos: la web no tiene servidor y los móviles no pueden avisar.

En el móvil, **Imprimir** prepara un PDF para imprimirlo, guardarlo o enviarlo.

**Varios cartones:** cada jugador puede llevar hasta 6 en su móvil con **+ Cartón** y pasar de uno a otro deslizando. Quien presenta también juega en el mismo aparato: **Mis cartones**.

**Cartones por adelantado:** en la portada, **Imprimir cartones** los prepara sin empezar partida. El día del juego, pulsa **Presentar una partida** y escribe el código que llevan impreso.

Los cartones tienen 3 líneas de 5 canciones. En papel y en pantallas anchas las líneas son filas; en el móvil en vertical, columnas. Las canciones van ordenadas por año, y el color indica la década: como mucho 3 de cada una, salvo que se elijan menos de 5 décadas.

**Anuncio:** si se activa, antes de cada canción una voz dice el título, el artista y el año, como quien canta los números. Viene apagado; se activa en **Anunciar cada canción**. No habla si el título en pantalla está oculto. Debajo se elige la voz, Dora o David, y **Escuchar** la prueba. Los anuncios están grabados, así que suenan igual en todos los aparatos; si una grabación no carga, la lee la voz del propio aparato.

**Atajos de teclado:** espacio para reproducir o pausar, flecha derecha para la siguiente.

## Jugar sin publicar nada (red local)

**Iniciar Bingo** abre el juego desde este PC (necesita Node.js). En ese modo los móviles deben estar en la misma wifi. Si no entran, desactiva la VPN y revisa que el cortafuegos de Windows permite Node.js.

## Música

El sonido son los fragmentos oficiales de 30 segundos de Apple Music y Deezer, así que hace falta internet pero no una cuenta. Están pensados para uso privado: para un bar o un acto público consulta las licencias (en España, SGAE y AGEDI-AIE) y las condiciones de Apple y Deezer.

En **Música > Con mi app**, el juego elige la canción y dice en qué minuto está el estribillo; tú la pones en Spotify, Apple Music, YouTube Music o Deezer. Spotify no se maneja solo porque sus normas para desarrolladores prohíben usar su API en juegos.

Con cartones ya impresos, «¿Cuándo sale el bingo?» adelanta el primer bingo sin quitar canciones: suenan las mismas, en un orden elegido para que algún cartón se complete antes. Es un cálculo de media, a partir de cuántos cartones se imprimieron y cuántos juegan.

## Añadir canciones

Añade líneas a `herramientas/canciones.txt` con el formato `año|título|artista|e` (`e` español, `i` internacional) y ejecuta:

    node herramientas/actualizar.mjs

Busca solo lo nuevo. Las canciones nuevas las anuncia la voz del aparato hasta que se graban con `herramientas/voces.py` (las instrucciones están al principio de ese archivo).

Para que llegue a la web, súbelo:

    git add -A
    git commit -m "Nuevas canciones"
    git push

La web se actualiza sola en un par de minutos. Hazlo entre partidas: la que esté a medias no se podrá seguir. Los cartones ya impresos siguen valiendo si solo **añades** canciones; si quitas o corriges alguna que ya estaba, dejan de valer.
