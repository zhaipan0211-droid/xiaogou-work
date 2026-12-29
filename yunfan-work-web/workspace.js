function tileArt(i){
 const palette=[['#db93ff','#9937fe','#4d13be'],['#8cecff','#16b8fb','#2744df'],['#ffde86','#ffaa3b','#e65e13'],['#7cdbfe','#5779fb','#702ede']][i]
 const art=[
  '<g transform="rotate(6 24 24)"><path d="M3 19 41 5q3-1 2 3L29 45l-9-17Z" fill="url(#tile0)"/><path d="M20 28 42 6 15 25l-1 11 8-5Z" fill="#5520c4"/><path d="M15 25 42 6 20 28l-6 8Z" fill="#e5b5ff"/><path d="M3 19 41 5 15 25Z" fill="#fff" opacity=".23"/></g>',
  '<g transform="rotate(10 24 24)"><rect x="11" y="5" width="29" height="36" rx="5" fill="#374ce2"/></g><g transform="rotate(-8 24 24)"><rect x="9" y="4" width="29" height="39" rx="5" fill="url(#tile1)"/><path d="M18 12l5 6 5-6M17 19h12m-12 5h12m-6-6v11M16 35h15" stroke="white" stroke-width="2.7" stroke-linecap="round" fill="none"/></g>',
  '<path d="M3 13q12-4 21 2 9-6 21-2v28q-11-4-21 1-11-5-21-1Z" fill="#e67613"/><path d="M7 7q9-2 17 5 8-7 17-5v28q-9-1-17 5-8-6-17-5Z" fill="url(#tile2)"/><path d="M24 12v28q-8-6-17-5V7q9-2 17 5Z" fill="#fff0ac" opacity=".63"/><path d="M12 15l7 2m-7 5 7 2m9-7 8-2m-8 9 8-2" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/>',
  '<rect x="4" y="25" width="11" height="17" rx="4" fill="url(#tile3)"/><rect x="18" y="15" width="11" height="27" rx="4" fill="url(#tile3)"/><rect x="32" y="5" width="11" height="37" rx="4" fill="url(#tile3)"/><path d="M7 30v8m14-18v17M35 10v27" stroke="white" stroke-width="1.5" opacity=".41" stroke-linecap="round"/>'
 ][i]
 return '<svg aria-hidden="true" viewBox="0 0 48 48"><defs><linearGradient id="tile'+i+'" x1=".1" y1="0" x2=".8" y2="1"><stop stop-color="'+palette[0]+'"/><stop offset=".5" stop-color="'+palette[1]+'"/><stop offset="1" stop-color="'+palette[2]+'"/></linearGradient></defs>'+art+'</svg>'
}
