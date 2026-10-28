// Plant library: Pacific Northwest nursery palette (seeded from Rocky Mountain Nursery's availability list)
// plus Willamette Valley natives. Sizes are typical mature landscape sizes in feet (spread, height): estimates to verify.
// Row: botanical | cultivar | common | category | spread | height | habit | texture | flags | foliage | bloom | note
// category: TD deciduous tree, TE broadleaf evergreen tree, TC conifer, TP palm, SD deciduous shrub, SE evergreen shrub,
//           SC conifer shrub, PE perennial, GR grass/sedge/rush, FE fern, GC groundcover, VI vine, SU succulent/spiky, FR fruit, BA bamboo
// habit: mo mound, la layered, va vase, op open, we weeping, co column, ti conifer tiers, fr palm, fe fern, cl clump, ro rosette, ma mat
// texture: f fine, m medium, c coarse, n needle
// flags: e evergreen, o open canopy, s multi-stem, n PNW native, w Willamette Valley native, i invasive concern
// foliage/bloom: color tokens (below) or #hex; '-' for none
export const PLANT_ROWS = `
# ---- Deciduous trees ----
Acer circinatum||Vine maple|TD|15|15|la|f|osnw|LG|-|Native understory tree; brilliant fall color
Acer circinatum|Pacific Fire|Vine maple|TD|10|15|va|f|osn|LG|-|Coral-red winter stems
Acer circinatum|Burgundy Jewel|Vine maple|TD|10|12|la|f|osn|PU|-|
Acer macrophyllum||Bigleaf maple|TD|50|60|mo|c|nw|G|-|Large native shade tree
Acer palmatum||Japanese maple|TD|20|20|la|f|o|G|-|
Acer palmatum|Bloodgood|Japanese maple|TD|20|20|la|f|o|RD|-|Deep red-purple leaves
Acer palmatum|Emperor I|Japanese maple|TD|15|15|la|f|o|RD|-|
Acer palmatum|Crimson King|Japanese maple|TD|15|15|la|f|o|RD|-|
Acer palmatum|Fireglow|Japanese maple|TD|12|15|la|f|o|RD|-|
Acer palmatum|Crimson Sentry|Japanese maple|TD|6|12|co|f|o|RD|-|Narrow upright form
Acer palmatum|Emerald Queen|Japanese maple|TD|15|20|la|f|o|G|-|
Acer palmatum|Oshio Beni|Japanese maple|TD|15|15|la|f|o|CO|-|Orange-red spring leaves
Acer palmatum|Sango Kaku|Coral bark maple|TD|15|20|va|f|o|YG|-|Coral-red winter bark
Acer palmatum|Seiryu|Japanese maple|TD|10|12|va|f|o|LG|-|Upright cutleaf
Acer palmatum|Shishigashira|Lion's head maple|TD|8|12|co|f||DG|-|Crinkled, tufted leaves
Acer palmatum|Butterfly|Japanese maple|TD|6|10|va|f|o|VA|-|Variegated cream and green
Acer palmatum|Burgundy Lace|Japanese maple|TD|15|12|la|f|o|RD|-|
Acer palmatum dissectum|Crimson Queen|Laceleaf Japanese maple|TD|10|8|we|f||RD|-|Weeping laceleaf
Acer palmatum dissectum|Tamukeyama|Laceleaf Japanese maple|TD|10|8|we|f||RD|-|Weeping laceleaf
Acer palmatum dissectum|Viridis|Laceleaf Japanese maple|TD|10|8|we|f||LG|-|Weeping green laceleaf
Acer griseum||Paperbark maple|TD|20|25|va|m|o|G|-|Peeling cinnamon bark
Acer platanoides|Columnar|Norway maple|TD|15|40|co|m|i|G|-|Norway maple seeds into PNW woodlands
Acer truncatum x platanoides|Pacific Sunset|Pacific Sunset maple|TD|25|30|mo|m||G|-|
Acer truncatum x platanoides|Norwegian Sunset|Norwegian Sunset maple|TD|25|35|mo|m||G|-|
Acer x freemanii|Autumn Blaze|Freeman maple|TD|40|50|mo|m||G|-|
Acer x freemanii|Autumn Fantasy|Freeman maple|TD|35|50|mo|m||G|-|
Acer x freemanii|Firefall|Freeman maple|TD|35|45|mo|m||G|-|
Acer x freemanii|Sienna Glen|Freeman maple|TD|30|50|mo|m||G|-|
Acer rubrum||Red maple|TD|30|40|mo|m||G|-|
Acer rubrum|Armstrong|Red maple|TD|15|45|co|m||G|-|Columnar
Acer rubrum|Bowhall|Red maple|TD|15|40|co|m||G|-|Narrow upright
Acer rubrum|Brandywine|Red maple|TD|25|30|mo|m||G|-|
Acer rubrum|Burgundy Belle|Red maple|TD|30|40|mo|m||G|-|
Acer rubrum|Celebration|Red maple|TD|25|45|mo|m||G|-|
Acer rubrum|Franksred (Red Sunset)|Red maple|TD|35|45|mo|m||G|-|
Acer rubrum|Northwoods|Red maple|TD|35|40|mo|m||G|-|
Acer rubrum|October Glory|Red maple|TD|35|40|mo|m||G|-|
Acer rubrum|Summer Red|Red maple|TD|25|30|mo|m||PU|-|
Acer rubrum|Sun Valley|Red maple|TD|25|30|mo|m||G|-|
Acer x freemanii|Summer Sensation|Red maple hybrid|TD|25|30|mo|m||G|-|
Acer saccharum|Commemoration|Sugar maple|TD|35|50|mo|m||G|-|
Acer saccharum|Fall Fiesta|Sugar maple|TD|40|50|mo|m||G|-|
Acer saccharum|Green Mountain|Sugar maple|TD|40|60|mo|m||G|-|
Acer saccharum|Legacy|Sugar maple|TD|35|50|mo|m||G|-|
Acer x freemanii|Highland Park|Maple|TD|30|45|mo|m||G|-|
Acer tataricum|GarAnn (Hot Wings)|Tatarian maple|TD|18|18|mo|m||G|#d9473a|Red summer seed wings
Albizia julibrissin||Mimosa / silk tree|TD|30|25|la|f|o|LG|#f0a3c8|
Alnus rubra||Red alder|TD|30|50|op|m|nw|G|-|Native pioneer tree; wet sites
Amelanchier alnifolia||Western serviceberry|TD|10|15|va|m|osnw|G|W|White spring flowers
Arbutus menziesii||Pacific madrone|TE|35|50|op|m|enw|DG|-|Native; peeling red bark, needs dry sites
Carpinus betulus|Fastigiata|Pyramidal hornbeam|TD|25|40|co|m||G|-|
Cercidiphyllum japonicum||Katsura tree|TD|35|45|mo|m||G|-|
Cercis canadensis||Eastern redbud|TD|25|25|la|m|o|G|M|
Cercis canadensis|Forest Pansy|Redbud|TD|25|20|la|m|o|PU|M|Purple leaves
Cercis canadensis|Merlot|Redbud|TD|20|15|la|m|o|PU|M|
Cercis canadensis|Hearts of Gold|Redbud|TD|20|20|la|m|o|GO|M|
Cercis canadensis|Flame Thrower|Redbud|TD|15|20|la|m|o|CO|M|
Cercis canadensis|Oklahoma|Redbud|TD|20|20|la|m|o|DG|HP|
Cercis canadensis|Ruby Falls|Weeping redbud|TD|6|6|we|m||PU|M|
Cercis canadensis|Lavender Twist|Weeping redbud|TD|8|6|we|m||G|LV|
Cercis canadensis|Pink Heartbreaker|Weeping redbud|TD|8|8|we|m||G|PK|
Chionanthus retusus||Chinese fringe tree|TD|20|20|mo|m|o|G|W|
Chitalpa tashkentensis|Morning Cloud|Chitalpa|TD|25|25|op|m|o|G|LV|
Chitalpa tashkentensis|Pink Dawn|Chitalpa|TD|25|25|op|m|o|G|PK|
Cladrastis kentukea||American yellowwood|TD|35|35|mo|m||G|W|
Cornus kousa||Kousa dogwood|TD|20|20|la|m|o|G|W|
Cornus kousa|Big Apple|Kousa dogwood|TD|20|20|la|m|o|G|W|
Cornus kousa|Blue Ray|Kousa dogwood|TD|18|18|la|m|o|G|W|
Cornus kousa|Champion's Gold|Kousa dogwood|TD|15|15|la|m|o|GO|W|
Cornus kousa|Galilean|Kousa dogwood|TD|18|20|la|m|o|G|W|
Cornus kousa|Heart Throb|Kousa dogwood|TD|18|20|la|m|o|G|PK|
Cornus kousa|Milky Way|Kousa dogwood|TD|20|20|la|m|o|G|W|
Cornus kousa|Radiant Rose|Kousa dogwood|TD|15|20|la|m|o|G|PK|
Cornus kousa|Rosabella|Kousa dogwood|TD|15|20|la|m|o|G|PK|
Cornus kousa|Rosy Teacups|Kousa dogwood|TD|15|15|la|m|o|G|PK|
Cornus kousa|Samaritan|Kousa dogwood|TD|15|15|la|m|o|VA|W|Variegated
Cornus kousa|Satomi|Kousa dogwood|TD|18|20|la|m|o|G|PK|
Cornus kousa|Scarlet Fire|Kousa dogwood|TD|15|20|la|m|o|G|HP|
Cornus kousa|Snow Towers|Kousa dogwood|TD|10|20|co|m||G|W|Upright
Cornus kousa|Snowy Peaks|Kousa dogwood|TD|15|20|la|m|o|G|W|
Cornus kousa|Greensleeves|Kousa dogwood|TD|20|20|la|m|o|G|W|
Cornus kousa|Hyperion|Kousa dogwood|TD|18|20|la|m|o|G|W|
Cornus kousa|Willowood Select|Kousa dogwood|TD|18|20|la|m|o|G|W|
Cornus x rutgersensis|Celestial Shadow|Hybrid dogwood|TD|18|20|la|m|o|GO|W|
Cornus x rutgersensis|Stellar Pink|Hybrid dogwood|TD|20|20|la|m|o|G|PK|
Cornus x rutgersensis|Starlight|Hybrid dogwood|TD|18|25|la|m|o|G|W|
Cornus x rutgersensis|Venus|Hybrid dogwood|TD|20|20|la|m|o|G|W|Very large white bracts
Cornus|Eddie's White Wonder|Hybrid dogwood|TD|20|25|la|m|o|G|W|Pacific dogwood hybrid
Cornus nuttallii||Pacific dogwood|TD|20|30|la|m|onw|G|W|Native; needs shade and good drainage
Cornus florida|Cherokee Brave|Flowering dogwood|TD|20|20|la|m|o|G|HP|
Cornus florida|Cloud Nine|Flowering dogwood|TD|20|20|la|m|o|G|W|
Cornus florida|Royal Red|Flowering dogwood|TD|20|20|la|m|o|G|R|
Cornus florida|Rubra|Flowering dogwood|TD|20|20|la|m|o|G|PK|
Cornus florida|Grand Scarlet|Flowering dogwood|TD|20|20|la|m|o|G|R|
Crataegus douglasii||Black hawthorn|TD|15|20|mo|m|nw|G|W|Native thicket tree
Fagus sylvatica|Dawyck Gold|Columnar beech|TD|10|40|co|m||GO|-|
Fagus sylvatica|Dawyck Purple|Columnar beech|TD|10|40|co|m||PU|-|
Fraxinus americana|Autumn Purple|White ash|TD|40|50|mo|m||G|-|
Fraxinus latifolia||Oregon ash|TD|35|50|op|m|nw|G|-|Native; wet sites
Fraxinus pennsylvanica|Summit|Green ash|TD|25|45|mo|m||G|-|
Fraxinus angustifolia|Raywood|Raywood ash|TD|25|30|mo|f||G|-|
Ginkgo biloba|Autumn Gold|Ginkgo|TD|30|45|mo|m||G|-|
Ginkgo biloba|Elmwood|Ginkgo|TD|25|45|mo|m||G|-|
Ginkgo biloba|Golden Globe|Ginkgo|TD|35|40|mo|m||G|-|
Ginkgo biloba|Magyar|Ginkgo|TD|20|50|co|m||G|-|
Ginkgo biloba|Presidential Gold|Ginkgo|TD|30|50|mo|m||G|-|
Ginkgo biloba|Princeton Sentry|Ginkgo|TD|15|50|co|m||G|-|
Ginkgo biloba|Shangri-La|Ginkgo|TD|30|50|mo|m||G|-|
Gymnocladus dioicus||Kentucky coffeetree|TD|40|60|op|c|o|G|-|
Liquidambar styraciflua|Burgundy Blush|Sweetgum|TD|30|50|mo|m||G|-|Seedless
Liquidambar styraciflua|Palo Alto|Sweetgum|TD|30|50|mo|m||G|-|
Magnolia|Alexandrina|Saucer magnolia|TD|20|20|va|c|o|G|PK|
Magnolia|Ann|Magnolia|TD|10|10|va|c|o|G|M|
Magnolia|Butterflies|Yellow magnolia|TD|15|20|va|c|o|G|Y|
Magnolia|Cameo|Magnolia|TD|15|20|va|c|o|G|PK|
Magnolia|Elizabeth|Yellow magnolia|TD|20|30|va|c|o|G|Y|
Magnolia|Flamingo|Magnolia|TD|15|25|va|c|o|G|PK|
Magnolia|Galaxy|Magnolia|TD|20|30|va|c|o|G|M|
Magnolia|Jane Platt|Star magnolia|TD|15|15|va|m|o|G|PK|
Magnolia|Leonard Messel|Loebner magnolia|TD|20|20|va|m|o|G|PK|
Magnolia|Paul Cook|Magnolia|TD|20|25|va|c|o|G|PK|
Magnolia|Rose Marie|Magnolia|TD|15|20|va|c|o|G|PK|
Magnolia|Susan|Magnolia|TD|10|10|va|c|o|G|M|
Magnolia|Vulcan|Magnolia|TD|15|20|va|c|o|G|R|
Magnolia|Waterlily|Star magnolia|TD|15|15|va|m|o|G|W|
Magnolia|Yellow Bird|Yellow magnolia|TD|20|30|va|c|o|G|Y|
Magnolia macrophylla|Ashei|Ashe magnolia|TD|15|15|op|c|o|G|W|Huge leaves
Malus|Indian Summer|Crabapple|TD|20|20|mo|m|o|G|PK|
Malus fusca||Pacific crabapple|TD|20|25|op|m|onw|G|W|Native; wet sites
Morus alba|Silk Hope|Mulberry|TD|25|30|mo|c||G|-|
Nyssa sylvatica||Black tupelo|TD|25|40|mo|m||G|-|
Nyssa sylvatica|Green Gable|Black tupelo|TD|25|35|mo|m||G|-|
Nyssa sylvatica|Wildfire|Black tupelo|TD|25|40|mo|m||G|-|
Oxydendrum arboreum||Sourwood|TD|20|30|op|m|o|G|W|
Parrotia persica|Golden Bell Tower|Persian ironwood|TD|8|25|co|m||G|-|
Pistacia chinensis||Chinese pistache|TD|30|35|mo|f||G|-|
Pistacia chinensis|Red Push|Chinese pistache|TD|30|35|mo|f||G|-|
Populus tremuloides||Quaking aspen|TD|20|40|op|m|on|G|-|Native; spreads by roots
Populus tremula|Erecta|Columnar aspen|TD|8|40|co|m||G|-|
Populus tremuloides|Dancing Flame|Quaking aspen|TD|20|40|op|m|o|G|-|
Prunus|Okame|Flowering cherry|TD|20|25|va|m|o|G|HP|
Prunus x yedoensis|Akebono|Yoshino cherry|TD|25|25|va|m|o|G|PK|
Prunus serrulata|Kwanzan|Flowering cherry|TD|25|25|va|m|o|G|PK|
Prunus sargentii|Columnaris|Columnar Sargent cherry|TD|15|35|co|m||G|PK|
Prunus|Snow Fountains|Weeping cherry|TD|8|12|we|m||G|W|
Prunus subhirtella|Pendula Double|Weeping cherry|TD|15|15|we|m||G|PK|
Prunus|Weeping Extraordinaire|Weeping cherry|TD|12|15|we|m||G|PK|
Prunus cerasifera|Krauter Vesuvius|Purple leaf plum|TD|15|20|mo|m||PU|PK|
Prunus emarginata||Bitter cherry|TD|20|30|op|m|onw|G|W|Native
Pyrus calleryana|Aristocrat|Callery pear|TD|25|35|mo|m|i|G|W|Callery pear naturalizes; restricted in some states
Pyrus calleryana|Chanticleer|Callery pear|TD|15|35|co|m|i|G|W|Callery pear naturalizes; restricted in some states
Pyrus calleryana|Redspire|Callery pear|TD|20|35|mo|m|i|G|W|Callery pear naturalizes; restricted in some states
Quercus garryana||Oregon white oak|TD|60|50|op|c|nw|G|-|Native keystone oak of the valley
Quercus kelloggii||California black oak|TD|40|50|op|c|n|G|-|Native in southern Willamette foothills
Quercus x|Kindred Spirit|Columnar oak|TD|6|30|co|m||G|-|
Quercus palustris||Pin oak|TD|40|60|mo|m||G|-|
Quercus x warei|Regal Prince|Columnar oak|TD|20|45|co|m||G|-|
Quercus rubra||Red oak|TD|50|60|mo|c||G|-|
Rhamnus purshiana||Cascara|TD|15|25|op|m|onw|G|-|Native small tree
Salix babylonica||Weeping willow|TD|40|40|we|f||LG|-|
Salix integra|Hakuro Nishiki|Dappled willow|SD|8|10|mo|f||VA|-|Pink and white new growth
Sequoiadendron giganteum|Pendulum|Weeping giant sequoia|TC|8|40|co|n|e|BL|-|
Styrax japonicus||Japanese snowbell|TD|20|25|la|m|o|G|W|
Styrax japonicus|Evening Light|Japanese snowbell|TD|15|20|la|m|o|PU|W|
Styrax japonicus|Marley's Pink|Weeping snowbell|TD|10|12|we|m||G|PK|
Syringa reticulata|Ivory Silk|Japanese tree lilac|TD|15|25|mo|m||G|W|
Tilia americana|American Sentry|American linden|TD|25|50|mo|c||G|-|
Tilia cordata|Greenspire|Littleleaf linden|TD|30|40|mo|m||G|-|
Zelkova serrata|Green Vase|Zelkova|TD|40|60|va|f||G|-|
# ---- Evergreen broadleaf trees ----
Arbutus unedo|Compacta|Strawberry tree|SE|8|8|mo|m|e|DG|W|
Eucalyptus gunnii||Cider gum|TE|20|40|op|m|e|BL|-|
Magnolia grandiflora|Little Gem|Southern magnolia|TE|10|20|mo|c|e|DG|W|
Magnolia grandiflora|Majestic Beauty|Southern magnolia|TE|25|40|mo|c|e|DG|W|
Magnolia grandiflora|Victoria|Southern magnolia|TE|20|30|mo|c|e|DG|W|
Magnolia grandiflora|D.D. Blanchard|Southern magnolia|TE|25|40|mo|c|e|DG|W|
Olea europaea|Arbequina|Olive|TE|15|15|op|f|eos|SI|-|
Myrica californica||Pacific wax myrtle|SE|10|15|mo|m|en|DG|-|Native to the Oregon coast
Prunus lusitanica||Portugal laurel|TE|15|20|mo|m|ei|DG|W|Birds spread seed into woodlands
# ---- Conifers ----
Abies lasiocarpa||Subalpine fir|TC|10|30|ti|n|en|BL|-|Native to the Cascades
Abies grandis||Grand fir|TC|25|100|ti|n|enw|DG|-|Native
Araucaria araucana||Monkey puzzle|TC|25|50|ti|c|e|DG|-|
Calocedrus decurrens||Incense cedar|TC|15|60|co|f|enw|DG|-|Native; drought tolerant screen
Cedrus atlantica|Glauca|Blue Atlas cedar|TC|30|50|ti|n|e|BL|-|
Cedrus atlantica|Glauca Pendula|Weeping blue Atlas cedar|TC|15|15|we|n|e|BL|-|
Cedrus libani|Glauca Pendula|Weeping cedar of Lebanon|TC|10|10|we|n|e|BL|-|
Cedrus deodara||Deodar cedar|TC|30|50|ti|n|e|#6d8770|-|
Cedrus deodara|Aurea|Golden deodar cedar|TC|20|30|ti|n|e|GO|-|
Cedrus deodara|Girard's Weeping|Weeping deodar|TC|8|10|we|n|e|BL|-|
Chamaecyparis lawsoniana|Ellwood's Pillar|Lawson cypress|SC|3|8|co|f|e|BL|-|
Chamaecyparis nootkatensis|Green Arrow|Weeping Alaska cedar|TC|4|30|co|f|en|DG|-|Very narrow
Chamaecyparis nootkatensis|Pendula|Weeping Alaska cedar|TC|12|35|we|f|en|DG|-|
Chamaecyparis obtusa|Aurea|Golden hinoki cypress|TC|10|20|ti|f|e|GO|-|
Chamaecyparis obtusa|Compacta|Dwarf hinoki cypress|SC|4|5|mo|f|e|DG|-|
Chamaecyparis obtusa|Fernspray Gold|Hinoki cypress|SC|6|10|la|f|e|GO|-|
Chamaecyparis obtusa|Gracilis|Hinoki cypress|TC|8|15|ti|f|e|DG|-|
Chamaecyparis obtusa|Kosteri|Dwarf hinoki cypress|SC|4|5|la|f|e|DG|-|
Chamaecyparis obtusa|Nana|Dwarf hinoki cypress|SC|3|3|mo|f|e|DG|-|
Chamaecyparis obtusa|Hage (Habari)|Dwarf hinoki cypress|SC|2|3|mo|f|e|DG|-|
Chamaecyparis pisifera|Curly Tops|Sawara cypress|SC|3|4|mo|f|e|BL|-|
Chamaecyparis pisifera|Gold Mop|Sawara cypress|SC|5|4|mo|f|e|GO|-|
Chamaecyparis pisifera|Cyanoviridis (Boulevard)|Sawara cypress|SC|4|6|mo|f|e|BL|-|
Chamaecyparis lawsoniana|Wissel's Saguaro|Lawson cypress|TC|5|15|co|f|e|BL|-|Irregular branched column
Cryptomeria japonica|Compressa|Dwarf Japanese cedar|SC|3|3|mo|f|e|DG|-|
Cryptomeria japonica|Mushroom|Japanese cedar|SC|5|5|mo|f|e|DG|-|
Cryptomeria japonica|Sekkan-sugi|Japanese cedar|TC|12|30|ti|f|e|YG|-|Cream-gold tips
Cupressus arizonica|Limelight|Arizona cypress|TC|8|20|co|f|e|YG|-|
Cupressus macrocarpa|Castlewellan Gold|Leyland cypress|TC|10|30|co|f|e|GO|-|
Cupressus x leylandii||Leyland cypress|TC|15|60|co|f|e|DG|-|Fast screen; gets very large
Cupressus x leylandii|Gold Rider|Leyland cypress|TC|10|30|co|f|e|GO|-|
Cupressus macrocarpa|Goldcrest (Wilma)|Monterey cypress|SC|3|8|co|f|e|GO|-|
Cupressus macrocarpa|Gold Pillar|Monterey cypress|TC|4|15|co|f|e|GO|-|
Cupressus sempervirens||Italian cypress|TC|5|40|co|f|e|DG|-|
Cupressus sempervirens|Tiny Tower|Italian cypress|TC|3|20|co|f|e|BL|-|
Juniperus chinensis|Torulosa (Hollywood)|Hollywood juniper|TC|10|20|op|n|e|DG|-|Twisted, irregular form
Juniperus scopulorum|Moonglow|Rocky Mountain juniper|TC|6|15|co|n|e|BL|-|
Juniperus chinensis|Pencil Point|Columnar juniper|SC|2|6|co|n|e|BL|-|
Juniperus horizontalis|Blue Chip|Creeping juniper|GC|8|1|ma|n|e|BL|-|
Juniperus x pfitzeriana|Old Gold|Juniper|SC|6|3|mo|n|e|GO|-|
Juniperus sabina|Buffalo|Savin juniper|GC|8|1|ma|n|e|DG|-|
Picea abies|Cupressina|Columnar Norway spruce|TC|8|40|co|n|e|DG|-|
Picea abies|Nidiformis|Bird's nest spruce|SC|5|3|mo|n|e|DG|-|
Picea glauca|Conica|Dwarf Alberta spruce|SC|4|10|co|n|e|LG|-|
Picea pungens|Bacheri|Colorado blue spruce|TC|10|20|ti|n|e|BL|-|
Picea pungens|Fat Albert|Colorado blue spruce|TC|10|15|ti|n|e|BL|-|
Picea pungens|Globosa|Dwarf blue spruce|SC|5|3|mo|n|e|BL|-|
Pinus bungeana||Lacebark pine|TC|20|40|op|n|es|DG|-|Mottled bark
Pinus contorta||Shore pine|TC|20|30|op|n|enw|DG|-|Native; wet prairies to coast
Pinus flexilis|Vanderwolf's Pyramid|Limber pine|TC|15|25|ti|n|e|BL|-|
Pinus mugo|Pumilio|Mugo pine|SC|6|4|mo|n|e|DG|-|
Pinus nigra|Oregon Green|Austrian pine|TC|15|20|ti|n|e|DG|-|
Pinus ponderosa||Ponderosa pine|TC|30|80|op|n|enw|DG|-|Willamette Valley ponderosa
Pinus strobus|Fastigiata|Columnar white pine|TC|10|40|co|n|e|BL|-|
Pinus strobus|Pendula|Weeping white pine|TC|12|12|we|n|e|BL|-|
Pinus strobus|Torulosa|Twisted white pine|TC|15|25|op|n|e|BL|-|
Pinus sylvestris||Scotch pine|TC|25|50|op|n|e|BL|-|
Pinus thunbergii||Japanese black pine|TC|20|30|op|n|e|DG|-|
Podocarpus alpinus|Red Tip|Podocarpus|SC|4|3|mo|f|e|DG|-|
Pseudotsuga menziesii||Douglas fir|TC|40|150|ti|n|enw|DG|-|Native; very large
Sciadopitys verticillata||Japanese umbrella pine|TC|10|25|ti|n|e|DG|-|
Sequoiadendron giganteum||Giant sequoia|TC|30|100|ti|n|e|BL|-|
Sequoia sempervirens|Aptos Blue|Coast redwood|TC|20|80|ti|n|e|BL|-|
Sequoia sempervirens|Soquel|Coast redwood|TC|20|80|ti|n|e|DG|-|
Sequoia sempervirens|Steel Blue|Coast redwood|TC|10|20|ti|n|e|BL|-|
Taxus baccata|Fastigiata (Stricta)|Irish yew|SC|4|15|co|n|e|DG|-|
Taxus x media|Densiformis|Yew|SC|5|4|mo|n|e|DG|-|
Taxus x media|Hicksii|Hicks yew|SC|5|12|co|n|e|DG|-|
Taxus x media|H.M. Eddie|Yew|SC|5|15|co|n|e|DG|-|
Taxus brevifolia||Pacific yew|TC|15|25|op|n|enw|DG|-|Native understory conifer
Thuja occidentalis|Emerald Green|Arborvitae|SC|4|15|co|f|e|DG|-|
Thuja occidentalis|Yellow Ribbon|Arborvitae|SC|4|10|co|f|e|GO|-|
Thuja occidentalis|Rheingold|Arborvitae|SC|4|5|mo|f|e|GO|-|
Thuja occidentalis|Tom Thumb|Arborvitae|SC|2|2|mo|f|e|DG|-|
Thuja plicata||Western red cedar|TC|25|100|ti|f|enw|DG|-|Native
Thuja plicata|Green Giant|Arborvitae|TC|15|40|co|f|e|DG|-|
Thuja plicata|Excelsa|Western red cedar|TC|15|40|co|f|en|DG|-|
Thuja plicata|Hogan|Western red cedar|TC|10|30|co|f|en|DG|-|Narrow screen
Thuja plicata|Virescens|Western red cedar|TC|10|35|co|f|en|DG|-|
Tsuga heterophylla||Western hemlock|TC|25|100|ti|n|enw|DG|-|Native
Tsuga mertensiana||Mountain hemlock|TC|12|25|ti|n|en|BL|-|Native to the Cascades
Cephalotaxus harringtonia|Fastigiata|Plum yew|SC|4|8|co|n|e|DG|-|
Cephalotaxus harringtonia|Fastigiata Aurea|Golden plum yew|SC|4|8|co|n|e|GO|-|
Cephalotaxus harringtonia|Duke Gardens|Plum yew|SC|4|3|mo|n|e|DG|-|
# ---- Palms ----
Trachycarpus fortunei||Windmill palm|TP|10|20|fr|c|e|DG|-|
Chamaerops humilis||Mediterranean fan palm|TP|8|8|fr|c|es|BL|-|
Musa basjoo||Hardy banana|PE|8|12|ro|c||LG|-|Dies back in winter
# ---- Deciduous shrubs ----
Callicarpa bodinieri|Profusion|Beautyberry|SD|6|8|va|m|o|G|P|Purple berries in fall
Chaenomeles|Texas Scarlet|Flowering quince|SD|5|3|mo|m||G|R|
Cornus alba|Elegantissima|Variegated dogwood|SD|8|8|va|m|s|VA|-|Red winter stems
Cornus sericea||Red-twig dogwood|SD|8|8|va|m|snw|G|W|Native; red winter stems, wet sites
Cornus sericea|Baileyi|Red-twig dogwood|SD|8|8|va|m|snw|G|W|
Cornus sericea|Flaviramea (Yellow Twig)|Yellow-twig dogwood|SD|8|8|va|m|sn|G|W|
Cornus sericea|Kelseyi|Dwarf red-twig dogwood|SD|3|2|mo|m|sn|G|-|
Cotinus coggygria|Royal Purple|Smokebush|SD|10|12|mo|m||PU|#c9a6b8|
Cotinus coggygria|Golden Spirit|Smokebush|SD|8|8|mo|m||GO|#e9d6b8|
Diervilla sessilifolia|Firefly Nightglow|Bush honeysuckle|SD|4|4|mo|m||PU|Y|
Euonymus alatus|Compactus|Burning bush|SD|8|8|mo|m|i|G|-|Invasive in eastern US; spreads by seed
Forsythia x intermedia|Lynwood Gold|Forsythia|SD|8|8|va|m||G|Y|
Fothergilla|Mount Airy|Fothergilla|SD|5|5|mo|m||G|W|
Fuchsia magellanica||Hardy fuchsia|SD|5|5|mo|f||G|R|
Holodiscus discolor||Oceanspray|SD|10|12|va|m|snw|G|#efe5c8|Native; creamy flower plumes
Hydrangea arborescens|Annabelle|Smooth hydrangea|SD|5|4|mo|c||G|W|
Hydrangea arborescens|Lime Rickey|Smooth hydrangea|SD|4|4|mo|c||G|#d8e6a2|
Hydrangea macrophylla||Bigleaf hydrangea|SD|5|5|mo|c||G|B|
Hydrangea macrophylla|All Summer Beauty|Bigleaf hydrangea|SD|4|4|mo|c||G|B|
Hydrangea macrophylla|Merritt's Supreme|Bigleaf hydrangea|SD|4|4|mo|c||G|PK|
Hydrangea macrophylla|BloomStruck|Bigleaf hydrangea|SD|4|4|mo|c||G|LV|
Hydrangea macrophylla|Blue Wave|Lacecap hydrangea|SD|5|5|mo|c||G|B|
Hydrangea macrophylla|Eclipse|Bigleaf hydrangea|SD|3|3|mo|c||PU|PK|
Hydrangea macrophylla|Miss Saori|Bigleaf hydrangea|SD|3|3|mo|c||PU|PK|
Hydrangea macrophylla|Nikko Blue|Bigleaf hydrangea|SD|5|5|mo|c||G|B|
Hydrangea macrophylla|Glowing Embers|Bigleaf hydrangea|SD|4|4|mo|c||G|HP|
Hydrangea macrophylla|Harlequin|Bigleaf hydrangea|SD|4|4|mo|c||G|M|
Hydrangea macrophylla|Pink Dynamo|Bigleaf hydrangea|SD|4|4|mo|c||G|HP|
Hydrangea paniculata|Limelight|Panicle hydrangea|SD|6|7|mo|m||G|#e2ecb8|
Hydrangea paniculata|Little Lime|Panicle hydrangea|SD|4|4|mo|m||G|#e2ecb8|
Hydrangea paniculata|Quick Fire|Panicle hydrangea|SD|6|7|mo|m||G|PK|
Hydrangea paniculata|Vanilla Strawberry|Panicle hydrangea|SD|5|6|mo|m||G|PK|
Hydrangea paniculata|Bombshell|Panicle hydrangea|SD|3|3|mo|m||G|W|
Hydrangea paniculata|Snow Mountain|Panicle hydrangea|SD|5|6|mo|m||G|W|
Hydrangea quercifolia|Munchkin|Oakleaf hydrangea|SD|4|3|mo|c||G|W|
Hydrangea quercifolia|Ruby Slippers|Oakleaf hydrangea|SD|5|4|mo|c||G|PK|
Hydrangea quercifolia|Snow Queen|Oakleaf hydrangea|SD|6|6|mo|c||G|W|
Hibiscus syriacus|Minerva|Rose of Sharon|SD|6|8|va|m||G|LV|
Hibiscus syriacus|Aphrodite|Rose of Sharon|SD|6|8|va|m||G|PK|
Hibiscus syriacus|Blushing Bride|Rose of Sharon|SD|4|5|va|m||G|PK|
Hibiscus|Summer Carnival|Hardy hibiscus|PE|4|4|mo|c||G|PK|Dies back in winter
Oemleria cerasiformis||Indian plum|SD|8|12|va|m|osnw|G|W|Native; earliest spring bloom
Philadelphus lewisii||Lewis' mock orange|SD|8|8|va|m|snw|G|W|Native; fragrant
Physocarpus capitatus||Pacific ninebark|SD|8|10|va|m|snw|G|W|Native
Physocarpus opulifolius|Little Devil|Ninebark|SD|4|4|mo|m||PU|PK|
Potentilla fruticosa|Goldfinger|Shrubby cinquefoil|SD|3|3|mo|f||G|Y|
Potentilla fruticosa|Pink Princess|Shrubby cinquefoil|SD|3|3|mo|f||G|PK|
Potentilla fruticosa|Red Ace|Shrubby cinquefoil|SD|3|2|mo|f||G|O|
Rhododendron|Exbury hybrids|Deciduous azalea|SD|5|6|mo|m||G|O|
Rhododendron|Northern Hi-Lights|Deciduous azalea|SD|5|5|mo|m||G|Y|
Rhododendron occidentale||Western azalea|SD|6|8|op|m|n|G|#f6d6c8|Native to southern Oregon
Ribes alpinum||Alpine currant|SD|4|5|mo|f||G|-|
Ribes sanguineum||Red-flowering currant|SD|8|8|va|m|snw|G|HP|Native; hummingbird favorite
Rosa|Double Knock Out|Shrub rose|SD|4|4|mo|m||G|R|
Rosa|Pink Double Knock Out|Shrub rose|SD|4|4|mo|m||G|PK|
Rosa|Sunny Knock Out|Shrub rose|SD|4|4|mo|m||G|Y|
Rosa|Flower Carpet White|Groundcover rose|SD|3|2|mo|m||G|W|
Rosa|Flower Carpet Red|Groundcover rose|SD|3|2|mo|m||G|R|
Rosa|Forever and Ever Pink|Shrub rose|SD|4|4|mo|m||G|PK|
Rosa|Joseph's Coat|Climbing rose|VI|6|10|op|m||G|O|
Rosa|Cecile Brunner (Climbing)|Climbing rose|VI|10|20|op|m||G|PK|
Rosa|Red Ribbons (Meidiland)|Groundcover rose|SD|4|2|mo|m||G|R|
Rosa|White Meidiland|Groundcover rose|SD|5|2|mo|m||G|W|
Rosa nutkana||Nootka rose|SD|6|6|va|m|snw|G|PK|Native
Rosa pisocarpa||Clustered wild rose|SD|6|6|va|m|snw|G|PK|Native; wet sites
Rosa woodsii||Woods' rose|SD|5|5|va|m|sn|G|PK|Native east of the Cascades
Rosa rugosa|Purple Pavement|Rugosa rose|SD|5|4|mo|c||G|M|
Rosa rugosa|Snow Pavement|Rugosa rose|SD|5|4|mo|c||G|LV|
Rubus parviflorus||Thimbleberry|SD|6|6|mo|c|snw|G|W|Native; spreads
Rubus spectabilis||Salmonberry|SD|6|8|va|m|snw|G|HP|Native; moist shade
Salix purpurea|Nana|Dwarf arctic willow|SD|5|5|mo|f||BL|-|
Sambucus nigra|Eva (Black Lace)|Elderberry|SD|6|8|mo|f||PU|PK|
Sambucus racemosa||Red elderberry|SD|10|12|va|m|snw|G|W|Native
Spiraea betulifolia|Tor|Birchleaf spirea|SD|3|3|mo|f||G|W|
Spiraea douglasii||Douglas spirea|SD|6|6|va|f|snw|G|PK|Native; wet sites, spreads
Spiraea japonica|Anthony Waterer|Spirea|SD|4|4|mo|f||G|PK|
Spiraea japonica|Flaming Mound|Spirea|SD|3|2|mo|f||CO|PK|
Spiraea japonica|Gold Mound|Spirea|SD|3|3|mo|f||GO|PK|
Spiraea japonica|Little Princess|Spirea|SD|3|2|mo|f||G|PK|
Spiraea japonica|Magic Carpet|Spirea|SD|3|2|mo|f||GO|PK|
Spiraea x vanhouttei||Bridalwreath spirea|SD|8|7|va|f||G|W|
Spiraea x vanhouttei|Renaissance|Bridalwreath spirea|SD|7|7|va|f||G|W|
Symphoricarpos albus||Snowberry|SD|5|5|mo|f|snw|G|W|Native; white winter berries
Syringa|Bloomerang Dark Purple|Reblooming lilac|SD|5|5|mo|m||G|P|
Syringa patula|Miss Kim|Dwarf lilac|SD|5|6|mo|m||G|LV|
Syringa vulgaris|Sensation|Common lilac|SD|8|10|va|m||G|P|
Syringa vulgaris|Madame Lemoine|Common lilac|SD|8|10|va|m||G|W|
Vaccinium parvifolium||Red huckleberry|SD|6|8|op|f|snw|G|-|Native; grows on stumps
Viburnum plicatum|Mariesii|Doublefile viburnum|SD|10|8|la|m||G|W|Tiered branches
Weigela|Sonic Bloom Red|Weigela|SD|5|5|mo|m||G|R|
Weigela|Wine and Roses|Weigela|SD|5|5|mo|m||PU|HP|
Weigela|French Lace|Weigela|SD|5|5|mo|m||VA|R|
Buddleja|Miss Molly|Butterfly bush|SD|5|5|mo|m|i|SI|M|Oregon-listed noxious weed; only approved seedless cultivars may be sold
Buddleja|Miss Violet|Butterfly bush|SD|5|5|mo|m|i|SI|P|Oregon-listed noxious weed; only approved seedless cultivars may be sold
Berberis thunbergii|Aurea Nana|Japanese barberry|SD|3|3|mo|f|i|GO|-|Invasive in eastern US
Berberis thunbergii|Rose Glow|Japanese barberry|SD|5|5|mo|f|i|PU|-|Invasive in eastern US
Berberis thunbergii|Aurea|Japanese barberry|SD|4|4|mo|f|i|GO|-|Invasive in eastern US
Berberis thunbergii|Concorde|Japanese barberry|SD|2|2|mo|f|i|PU|-|Invasive in eastern US
Berberis thunbergii|Crimson Pygmy|Japanese barberry|SD|3|2|mo|f|i|PU|-|Invasive in eastern US
# ---- Evergreen shrubs ----
Abelia x grandiflora|Edward Goucher|Glossy abelia|SE|5|5|mo|f|e|G|PK|
Abelia x grandiflora|Kaleidoscope|Glossy abelia|SE|4|3|mo|f|e|GO|W|
Arctostaphylos|Howard McMinn|Manzanita|SE|6|5|mo|m|es|G|PK|
Arctostaphylos|Austin Griffiths|Manzanita|SE|8|10|op|m|es|G|PK|
Aucuba japonica|Gold Dust|Gold dust plant|SE|5|6|mo|c|e|#8a9a3a|-|Gold-speckled leaves
Aucuba japonica|Goldieana (Picturata)|Aucuba|SE|5|6|mo|c|e|GO|-|
Azalea|Evergreen azalea (assorted)|Evergreen azalea|SE|4|3|mo|f|e|DG|HP|
Azalea|Encore / Ever After Blush|Reblooming azalea|SE|3|3|mo|f|e|DG|PK|
Azalea|Ever After Pink|Reblooming azalea|SE|3|3|mo|f|e|DG|PK|
Azalea|Ever After Ruby|Reblooming azalea|SE|3|3|mo|f|e|DG|R|
Azalea|Johanna|Evergreen azalea|SE|4|4|mo|f|e|DG|R|
Azalea|Perfecto Mundo Double Pink|Reblooming azalea|SE|3|3|mo|f|e|DG|PK|
Azalea|Perfecto Mundo Double Purple|Reblooming azalea|SE|3|3|mo|f|e|DG|P|
Azalea|Perfecto Mundo Epic Pink|Reblooming azalea|SE|3|3|mo|f|e|DG|HP|
Azalea|Perfecto Mundo Orange|Reblooming azalea|SE|3|3|mo|f|e|DG|O|
Azalea|Perfecto Mundo Red|Reblooming azalea|SE|3|3|mo|f|e|DG|R|
Berberis|William Penn|Barberry|SE|4|4|mo|f|e|DG|Y|
Buxus sempervirens||Common boxwood|SE|5|6|mo|f|e|DG|-|
Buxus sempervirens|Suffruticosa|Edging boxwood|SE|2|2|mo|f|e|DG|-|
Buxus sempervirens|Graham Blandy|Columnar boxwood|SE|2|8|co|f|e|DG|-|
Buxus|Green Gem|Boxwood|SE|2|2|mo|f|e|DG|-|
Buxus|Green Mountain|Boxwood|SE|3|5|mo|f|e|DG|-|
Buxus|Green Velvet|Boxwood|SE|3|3|mo|f|e|DG|-|
Buxus microphylla|Green Beauty|Boxwood|SE|4|4|mo|f|e|DG|-|
Buxus microphylla|Winter Gem|Boxwood|SE|4|4|mo|f|e|DG|-|
Calluna vulgaris||Scotch heather|SE|2|1|mo|f|e|G|M|
Camellia japonica|Taylor's Perfection|Camellia|SE|8|10|mo|c|e|DG|PK|
Camellia japonica|Mrs. Tingley|Camellia|SE|6|8|mo|c|e|DG|PK|
Camellia|Spellbound|Camellia|SE|6|8|mo|c|e|DG|R|
Camellia japonica|April Kiss|Camellia|SE|6|8|mo|c|e|DG|PK|
Camellia japonica|Debutante|Camellia|SE|8|10|mo|c|e|DG|PK|
Camellia japonica|Glen 40|Camellia|SE|6|8|mo|c|e|DG|R|
Camellia japonica|King's Ransom|Camellia|SE|6|8|mo|c|e|DG|PK|
Camellia japonica|Kramer's Supreme|Camellia|SE|6|8|mo|c|e|DG|R|
Camellia japonica|Kumasaka|Camellia|SE|6|8|mo|c|e|DG|PK|
Camellia japonica|Pearl Maxwell|Camellia|SE|6|8|mo|c|e|DG|PK|
Camellia|Rosehill Red|Camellia|SE|6|8|mo|c|e|DG|R|
Camellia sasanqua|Kanjiro|Sasanqua camellia|SE|6|10|mo|m|e|DG|HP|Fall-blooming
Camellia sasanqua|Yuletide|Sasanqua camellia|SE|6|8|mo|m|e|DG|R|Winter-blooming
Carpenteria californica|Elizabeth|Bush anemone|SE|5|6|mo|m|e|G|W|
Ceanothus|Victoria|California lilac|SE|8|8|mo|f|e|DG|B|
Ceanothus velutinus||Snowbrush|SE|8|6|mo|m|en|DG|W|Native
Choisya ternata|Sundance|Mexican orange|SE|5|5|mo|m|e|GO|W|
Cistus x hybridus (corbariensis)||White rockrose|SE|4|3|mo|f|e|G|W|
Cistus x purpureus||Orchid rockrose|SE|4|4|mo|f|e|G|M|
Cistus|Maculatus|Rockrose|SE|4|3|mo|f|e|G|W|
Cistus salviifolius|Prostratus|Sageleaf rockrose|GC|5|2|ma|f|e|G|W|
Cistus|Sunset|Magenta rockrose|SE|4|3|mo|f|e|G|HP|
Cotoneaster dammeri|Coral Beauty|Bearberry cotoneaster|GC|6|2|ma|f|ei|DG|W|Bird-spread seed can naturalize
Cotoneaster horizontalis||Rockspray cotoneaster|SE|6|3|la|f|i|DG|-|Bird-spread seed can naturalize
Cotoneaster dammeri|Lowfast|Cotoneaster|GC|10|1|ma|f|ei|DG|W|Bird-spread seed can naturalize
Cotoneaster lacteus (parneyi)||Parney cotoneaster|SE|8|8|mo|m|ei|DG|W|Invasive in coastal Oregon and California
Daphne|Perfume Princess|Daphne|SE|4|4|mo|m|e|G|PK|
Daphne|Perfume Princess White|Daphne|SE|4|4|mo|m|e|G|W|
Daphne x transatlantica|Pink Fragrance|Daphne|SE|3|3|mo|f|e|G|PK|
Daphne x transatlantica|Eternal Fragrance|Daphne|SE|3|3|mo|f|e|G|W|
Daphne odora|Marginata|Winter daphne|SE|4|4|mo|m|e|VA|PK|
Daphne odora|Splash|Winter daphne|SE|4|4|mo|m|e|VA|PK|
Daphne x burkwoodii|Carol Mackie|Daphne|SE|3|3|mo|f|e|VA|PK|
Elaeagnus x ebbingei|Gilt Edge|Silverberry|SE|8|8|mo|m|e|GO|-|
Erica x darleyensis|Mediterranean Pink|Winter heath|SE|2|2|mo|f|e|G|PK|
Erica x darleyensis|Mediterranean White|Winter heath|SE|2|2|mo|f|e|G|W|
Escallonia|Pride of Donard|Escallonia|SE|5|5|mo|f|e|DG|PK|
Escallonia|Fradesii (Pink Princess)|Escallonia|SE|5|5|mo|f|e|DG|PK|
Euonymus fortunei|Emerald 'n' Gold|Wintercreeper|SE|3|2|mo|f|e|GO|-|
Euonymus fortunei|Emerald Gaiety|Wintercreeper|SE|3|3|mo|f|e|VA|-|
Euonymus fortunei|Moonshadow|Wintercreeper|SE|3|2|mo|f|e|GO|-|
Euonymus japonicus|Aureomarginatus|Japanese euonymus|SE|5|8|mo|m|e|GO|-|
Euonymus japonicus|Green Spire|Japanese euonymus|SE|2|6|co|m|e|DG|-|
Euonymus japonicus|Microphyllus|Boxleaf euonymus|SE|2|3|mo|f|e|DG|-|
Euonymus japonicus|Silver King|Japanese euonymus|SE|5|8|mo|m|e|VA|-|
Euonymus fortunei|Silver Queen|Wintercreeper|SE|4|4|mo|f|e|VA|-|
Feijoa sellowiana||Pineapple guava|SE|10|10|mo|m|e|SI|R|Edible fruit
Gardenia jasminoides|Chuck Hayes|Hardy gardenia|SE|3|3|mo|m|e|DG|W|
Gardenia jasminoides|Frost Proof|Hardy gardenia|SE|3|3|mo|m|e|DG|W|
Gardenia jasminoides|Kleim's Hardy|Hardy gardenia|SE|3|2|mo|m|e|DG|W|
Gaultheria shallon||Salal|SE|5|4|mo|m|enw|DG|W|Native; spreads in shade
Gaultheria procumbens|Cherry Berries|Wintergreen|GC|2|1|ma|f|e|DG|R|
Genista lydia||Lydia broom|SE|4|2|mo|f|e|G|Y|
Ilex x meserveae|Blue Maid|Blue holly|SE|8|12|mo|m|e|DG|-|
Ilex x meserveae|Dragon Lady|Holly|SE|4|15|co|m|e|DG|-|
Ilex crenata|Glow Stick|Japanese holly|SE|2|5|co|f|e|LG|-|
Ilex crenata|Compacta|Japanese holly|SE|5|5|mo|f|e|DG|-|
Ilex crenata|Convexa|Japanese holly|SE|6|5|mo|f|e|DG|-|
Ilex crenata|Helleri|Japanese holly|SE|4|3|mo|f|e|DG|-|
Ilex crenata|Sky Pencil|Japanese holly|SE|2|8|co|f|e|DG|-|
Kalmia latifolia|Nipmuck|Mountain laurel|SE|5|5|mo|m|e|DG|PK|
Kalmia latifolia|Pink Charm|Mountain laurel|SE|5|5|mo|m|e|DG|PK|
Kalmia latifolia|Raspberry Glow|Mountain laurel|SE|5|5|mo|m|e|DG|HP|
Kalmia latifolia|Snowdrift|Mountain laurel|SE|4|4|mo|m|e|DG|W|
Leucothoe|Rainbow|Leucothoe|SE|4|4|mo|m|e|VA|W|
Ligustrum|Sunshine|Privet|SE|4|4|mo|f|e|GO|-|Sterile cultivar
Ligustrum japonicum (texanum)||Texas privet|SE|8|10|mo|m|ei|DG|W|Bird-spread seed can naturalize
Lonicera nitida|Lemon Beauty|Boxleaf honeysuckle|SE|4|4|mo|f|e|VA|-|
Lonicera nitida|Baggesen's Gold|Boxleaf honeysuckle|SE|5|5|mo|f|e|GO|-|
Lonicera pileata||Privet honeysuckle|SE|6|3|la|f|e|DG|-|
Loropetalum chinense|Shang-White|Fringe flower|SE|5|5|mo|f|e|G|W|
Loropetalum chinense|Crimson Fire|Fringe flower|SE|3|3|mo|f|e|PU|HP|
Loropetalum chinense|Razzle Dazzle|Fringe flower|SE|3|3|mo|f|e|PU|HP|
Loropetalum chinense|Purple Majesty|Fringe flower|SE|5|5|mo|f|e|PU|HP|
Mahonia aquifolium||Tall Oregon grape|SE|5|6|mo|c|enw|DG|Y|Native; Oregon state flower
Mahonia nervosa||Low Oregon grape|GC|3|2|mo|c|enw|DG|Y|Native; woodland groundcover
Mahonia repens||Creeping Oregon grape|GC|3|1|ma|c|en|DG|Y|Native east of the Cascades
Mahonia x media|Winter Sun|Mahonia|SE|6|8|mo|c|e|DG|Y|
Nandina domestica||Heavenly bamboo|SE|4|6|mo|f|e|G|W|
Nandina domestica|Harbour Dwarf|Heavenly bamboo|SE|3|2|mo|f|e|G|-|
Nandina domestica|Compacta Nana|Heavenly bamboo|SE|2|2|mo|f|e|G|-|
Nandina domestica|Moyer's Red|Heavenly bamboo|SE|4|6|mo|f|e|CO|W|
Nandina domestica|Gulf Stream|Heavenly bamboo|SE|3|3|mo|f|e|CO|-|
Nandina domestica|Tuscan Flame|Heavenly bamboo|SE|2|2|mo|f|e|CO|-|
Nandina domestica|Twilight|Heavenly bamboo|SE|3|4|mo|f|e|VA|-|
Osmanthus x burkwoodii||Burkwood osmanthus|SE|6|8|mo|f|e|DG|W|
Osmanthus heterophyllus|Goshiki|False holly|SE|4|4|mo|m|e|VA|-|
Pieris japonica|Cavatine|Lily of the valley shrub|SE|3|2|mo|f|e|DG|W|
Pieris japonica|Flaming Silver|Pieris|SE|4|4|mo|f|e|VA|W|
Pieris japonica|Katsura|Pieris|SE|5|5|mo|f|e|DG|PK|
Pieris japonica|Mountain Fire|Pieris|SE|5|6|mo|f|e|DG|W|Red new growth
Pieris japonica|Sarabande|Pieris|SE|3|3|mo|f|e|DG|W|
Pieris japonica|Valley Valentine|Pieris|SE|5|6|mo|f|e|DG|R|
Pieris japonica|Fire and Ice|Pieris|SE|4|4|mo|f|e|VA|W|
Photinia x fraseri|Fireball Red|Photinia|SE|5|5|mo|m|e|DG|W|Red new growth
Pittosporum tenuifolium|Cream de Mint|Kohuhu|SE|3|3|mo|f|e|VA|-|
Pittosporum tobira|Wheeler's Dwarf|Dwarf mock orange|SE|4|2|mo|m|e|DG|W|
Prunus laurocerasus||English laurel|SE|20|20|mo|c|ei|DG|W|Invasive in PNW forests
Prunus laurocerasus|Mount Vernon|English laurel|SE|6|2|mo|c|ei|DG|W|Invasive in PNW forests
Prunus laurocerasus|Schipkaensis|Skip laurel|SE|8|10|mo|c|ei|DG|W|Invasive in PNW forests
Prunus laurocerasus|Otto Luyken|English laurel|SE|6|4|mo|c|ei|DG|W|Invasive in PNW forests
Prunus laurocerasus|Nana|English laurel|SE|5|4|mo|c|ei|DG|W|Invasive in PNW forests
Rhododendron|PJM|Rhododendron|SE|5|5|mo|m|e|DG|LV|
Rhododendron||Rhododendron (assorted)|SE|6|6|mo|c|e|DG|PK|
Rhododendron macrophyllum||Pacific rhododendron|SE|8|10|op|c|en|DG|PK|Native
Rosmarinus officinalis|Arp (Hill Hardy)|Rosemary|SE|4|4|mo|n|e|SI|LV|
Rosmarinus officinalis|Prostratus|Trailing rosemary|GC|5|2|ma|n|e|SI|LV|
Rosmarinus officinalis|Tuscan Blue|Rosemary|SE|4|6|co|n|e|SI|B|
Sarcococca ruscifolia||Sweet box|SE|4|4|mo|m|e|DG|W|Fragrant winter flowers
Skimmia japonica|Male|Skimmia|SE|4|3|mo|m|e|DG|W|
Teucrium chamaedrys||Wall germander|SE|2|1|mo|f|e|DG|M|
Vaccinium ovatum||Evergreen huckleberry|SE|6|6|mo|f|enw|DG|PK|Native; edible berries
Viburnum davidii||David viburnum|SE|4|3|mo|c|e|DG|W|
Viburnum tinus|Spring Bouquet|Laurustinus|SE|5|6|mo|m|e|DG|W|
Phlomis fruticosa||Jerusalem sage|SE|4|4|mo|c|e|SI|Y|
Lavandula x intermedia|Grosso|Lavandin|SE|3|3|mo|f|e|SI|P|
Lavandula x intermedia|Phenomenal|Lavandin|SE|3|3|mo|f|e|SI|P|
Lavandula x intermedia|Provence|Lavandin|SE|3|3|mo|f|e|SI|LV|
Lavandula angustifolia|Hidcote|English lavender|SE|2|2|mo|f|e|SI|P|
Lavandula stoechas|Anouk Supreme|Spanish lavender|SE|2|2|mo|f|e|SI|P|
Lavandula stoechas|Otto Quast|Spanish lavender|SE|3|3|mo|f|e|SI|P|
# ---- Perennials ----
Acanthus mollis||Bear's breeches|PE|4|4|ro|c||DG|LV|
Achillea|Moonshine|Yarrow|PE|2|2|mo|f||SI|Y|
Achillea millefolium|Paprika|Yarrow|PE|2|2|mo|f||G|R|
Achillea millefolium||Western yarrow|PE|2|2|mo|f|nw|G|W|Native
Agapanthus|Headbourne Hybrids|Lily of the Nile|PE|2|3|cl|m||G|B|
Agapanthus|Mood Indigo|Lily of the Nile|PE|2|3|cl|m||G|P|
Agastache|Kudos Coral|Hyssop|PE|2|2|mo|f||G|C|
Agastache|Sunrise Rose|Hyssop|PE|2|2|mo|f||G|PK|
Alstroemeria|Inticancha Little Miss Zoe|Peruvian lily|PE|1|1|mo|m||G|C|
Anemone x hybrida|Curtain Call|Japanese anemone|PE|2|2|mo|c||G|PK|
Anemone x hybrida|Honorine Jobert|Japanese anemone|PE|2|4|mo|c||G|W|
Aquilegia||Columbine (hybrids)|PE|1|2|mo|f||BL|LV|
Aquilegia formosa||Western columbine|PE|1|2|mo|f|nw|BL|R|Native
Armeria maritima|Alba|Sea thrift|PE|1|1|cl|f|e|G|W|
Asarum caudatum||Wild ginger|GC|2|1|ma|c|enw|DG|-|Native woodland groundcover
Aspidistra elatior||Cast iron plant|PE|2|2|cl|c|e|DG|-|
Aster|Kickin Lavender|Aster|PE|2|2|mo|f||G|LV|
Aster|Woods Pink|Aster|PE|2|1|mo|f||G|PK|
Symphyotrichum subspicatum||Douglas aster|PE|2|3|mo|f|nw|G|LV|Native
Astilbe|Amethyst|Astilbe|PE|2|3|mo|f||G|LV|
Astilbe|Chocolate Shogun|Astilbe|PE|2|2|mo|f||PU|PK|
Astilbe|Color Flash|Astilbe|PE|2|2|mo|f||PU|LV|
Astilbe|Younique Ruby Red|Astilbe|PE|2|2|mo|f||G|R|
Astilbe|Younique Salmon|Astilbe|PE|2|2|mo|f||G|C|
Bergenia cordifolia|Red Beauty|Bergenia|PE|2|1|ro|c|e|DG|HP|
Campanula poscharskyana||Serbian bellflower|GC|2|1|ma|f|e|G|LV|
Campanula|Telham Beauty|Bellflower|PE|1|2|mo|f||G|B|
Camassia quamash||Common camas|PE|1|2|cl|f|nw|G|B|Native bulb; wet prairies
Camassia leichtlinii||Great camas|PE|1|3|cl|f|nw|G|B|Native bulb
Canna|Black Knight|Canna|PE|2|5|ro|c||PU|R|
Canna|Pretoria (Bengal Tiger)|Canna|PE|2|5|ro|c||VA|O|
Canna||Red canna|PE|2|5|ro|c||G|R|
Canna|Stuttgart|Canna|PE|2|5|ro|c||VA|C|
Convallaria majalis|Bordeaux|Lily of the valley|GC|2|1|ma|m||G|W|
Coreopsis grandiflora|Early Sunrise|Coreopsis|PE|2|2|mo|f||G|Y|
Coreopsis verticillata|Moonbeam|Threadleaf coreopsis|PE|2|2|mo|f||G|Y|
Coreopsis verticillata|Zagreb|Threadleaf coreopsis|PE|2|1|mo|f||G|Y|
Crocosmia|Lucifer|Crocosmia|PE|2|3|cl|f||G|R|Spreads by corms
Dianthus|Brilliant|Dianthus|PE|1|1|mo|f|e|BL|HP|
Dianthus|Coconut Surprise|Dianthus|PE|1|1|mo|f|e|BL|W|
Dianthus gratianopolitanus|Firewitch|Cheddar pink|PE|1|1|mo|f|e|BL|M|
Dianthus|Silver Star|Dianthus|PE|1|1|mo|f|e|BL|PK|
Dicentra formosa||Western bleeding heart|PE|2|1|mo|f|nw|BL|PK|Native
Lamprocapnos spectabilis||Bleeding heart|PE|3|3|mo|m||G|PK|
Lamprocapnos spectabilis|Gold Heart|Bleeding heart|PE|3|3|mo|m||GO|PK|
Digitalis|Dalmatian Peach|Foxglove|PE|1|2|ro|c||G|C|
Digitalis|Dalmatian Purple|Foxglove|PE|1|2|ro|c||G|P|
Echinacea|Cheyenne Spirit|Coneflower|PE|2|3|mo|m||G|O|
Echinacea purpurea|Magnus|Coneflower|PE|2|3|mo|m||G|M|
Echinacea|PowWow Wild Berry|Coneflower|PE|2|2|mo|m||G|HP|
Erigeron speciosus||Showy fleabane|PE|2|2|mo|f|n|G|LV|Native
Eriophyllum lanatum||Oregon sunshine|PE|2|1|mo|f|nw|SI|Y|Native; dry sunny sites
Euphorbia|Ascot Rainbow|Spurge|PE|2|2|mo|f|e|VA|YG|
Euphorbia|Glacier Blue|Spurge|PE|2|2|mo|f|e|VA|-|
Euphorbia|Tasmanian Tiger|Spurge|PE|2|3|mo|f|e|VA|-|
Fragaria chiloensis||Coastal strawberry|GC|2|1|ma|m|en|DG|W|Native groundcover
Fragaria vesca||Woodland strawberry|GC|1|1|ma|m|nw|G|W|Native
Fragaria|Sweet Sunrise|Strawberry|FR|1|1|ma|m||G|W|
Gaura lindheimeri|Siskiyou Pink|Gaura|PE|3|3|op|f||G|PK|
Geranium x cantabrigiense|Biokovo|Hardy geranium|GC|2|1|mo|f||G|PK|
Geranium|Brookside|Hardy geranium|PE|2|2|mo|f||G|B|
Geranium x cantabrigiense|Cambridge|Hardy geranium|GC|2|1|mo|f||G|M|
Geranium|Max Frei|Bloody cranesbill|PE|1|1|mo|f||G|M|
Geranium x riversleaianum|Phillippe Vapelle|Hardy geranium|PE|1|1|mo|f||SI|LV|
Geranium sanguineum|New Hampshire Purple|Bloody cranesbill|PE|2|1|mo|f||G|M|
Geranium sanguineum|Album|Bloody cranesbill|PE|2|1|mo|f||G|W|
Helenium|Sahin's Early Flowerer|Sneezeweed|PE|2|3|mo|f||G|O|
Helianthemum|Belgravia Rose|Sun rose|PE|2|1|mo|f|e|SI|PK|
Helianthemum|Ben Fhada|Sun rose|PE|2|1|mo|f|e|SI|Y|
Hemerocallis|California Sunshine|Daylily|PE|2|2|cl|f||G|Y|
Hemerocallis|Happy Returns|Daylily|PE|2|2|cl|f||G|Y|
Hemerocallis|Stella de Oro|Daylily|PE|2|1|cl|f||G|Y|
Hemerocallis|Condilla|Daylily|PE|2|2|cl|f||G|O|
Hemerocallis|Double Pardon Me|Daylily|PE|2|2|cl|f||G|R|
Hemerocallis|Little Grapette|Daylily|PE|2|1|cl|f||G|P|
Hemerocallis|Outrageous|Daylily|PE|2|2|cl|f||G|O|
Hemerocallis|Pardon Me|Daylily|PE|2|2|cl|f||G|R|
Hemerocallis|Rosy Returns|Daylily|PE|2|1|cl|f||G|PK|
Hemerocallis|Stella Supreme|Daylily|PE|2|1|cl|f||G|Y|
Heuchera|Bressingham Hybrids|Coral bells|PE|1|1|mo|c|e|G|PK|
Heuchera|Copper King|Coral bells|PE|1|1|mo|c|e|CO|-|
Heuchera micrantha|Palace Purple|Coral bells|PE|2|2|mo|c|e|PU|W|
Heuchera|Plum Pudding|Coral bells|PE|1|1|mo|c|e|PU|-|
Heuchera sanguinea|Splendens|Coral bells|PE|1|1|mo|c|e|G|R|
Heuchera micrantha||Small-flowered alumroot|PE|1|1|mo|c|enw|G|W|Native
Hosta|Blue Angel|Hosta|PE|4|3|ro|c||BL|LV|
Hosta|Blue Giant|Hosta|PE|4|3|ro|c||BL|LV|
Hosta|Coquette|Hosta|PE|2|1|ro|c||VA|LV|
Hosta|Dancing Queen|Hosta|PE|3|2|ro|c||GO|LV|
Hosta|Great Expectations|Hosta|PE|3|2|ro|c||VA|W|
Hosta|Halcyon|Hosta|PE|3|1|ro|c||BL|LV|
Hosta|Jade Beauty|Hosta|PE|2|1|ro|c||G|LV|
Hosta|Minuteman|Hosta|PE|3|2|ro|c||VA|LV|
Hosta|Patriot|Hosta|PE|3|2|ro|c||VA|LV|
Hosta sieboldiana|Elegans|Hosta|PE|4|3|ro|c||BL|W|
Hosta|Silk Road|Hosta|PE|2|1|ro|c||VA|LV|
Hosta|Verna Jean|Hosta|PE|2|1|ro|c||VA|LV|
Hosta|Wide Brim|Hosta|PE|3|2|ro|c||VA|LV|
Iris ensata|Royal Robe|Japanese iris|PE|2|3|cl|f||G|P|
Iris ensata|Variegata|Japanese iris|PE|2|3|cl|f||VA|P|
Iris pallida|Variegata|Variegated sweet iris|PE|2|2|cl|f||VA|LV|
Iris sibirica|Butter and Sugar|Siberian iris|PE|2|2|cl|f||G|Y|
Iris sibirica|Caesar's Brother|Siberian iris|PE|2|3|cl|f||G|P|
Iris sibirica|White Swirl|Siberian iris|PE|2|3|cl|f||G|W|
Iris sibirica|Blue King|Siberian iris|PE|2|3|cl|f||G|B|
Iris sibirica|Sky Wings|Siberian iris|PE|2|3|cl|f||G|B|
Iris tenax||Oregon iris|PE|1|1|cl|f|nw|G|LV|Native
Kniphofia|Lemon Popsicle|Red hot poker|PE|2|2|cl|f||G|Y|
Kniphofia uvaria||Red hot poker|PE|3|4|cl|f||G|O|
Liatris spicata|Kobold|Gayfeather|PE|1|2|cl|f||G|M|
Ligularia dentata|Othello|Ligularia|PE|3|3|ro|c||PU|O|
Lithodora diffusa|Grace Ward|Lithodora|GC|2|1|ma|f|e|DG|B|
Lupinus|Gallery Mix|Lupine|PE|1|2|mo|m||G|LV|
Lupinus polyphyllus||Bigleaf lupine|PE|2|3|mo|m|nw|G|B|Native
Monarda|Grape Gumball|Bee balm|PE|2|1|mo|m||G|M|
Nepeta x faassenii|Walker's Low|Catmint|PE|3|2|mo|f||SI|LV|
Oxalis oregana||Redwood sorrel|GC|2|1|ma|m|n|G|PK|Native; deep shade
Oxalis|Myke|Oxalis|GC|1|1|ma|m||PU|PK|
Paeonia lactiflora|Alexander Fleming|Peony|PE|3|3|mo|c||G|PK|
Paeonia lactiflora|Monsieur Jules Elie|Peony|PE|3|3|mo|c||G|PK|
Penstemon|Beverly Jensen|Beardtongue|PE|2|2|mo|f||G|R|
Penstemon|Midnight|Beardtongue|PE|2|3|mo|f||G|P|
Penstemon serrulatus||Cascade penstemon|PE|2|2|mo|f|nw|G|P|Native
Perovskia atriplicifolia||Russian sage|PE|3|4|op|f||SI|LV|
Perovskia|Little Spires|Russian sage|PE|2|3|op|f||SI|LV|
Phlox subulata|Emerald Blue|Creeping phlox|GC|2|1|ma|f|e|G|LV|
Rudbeckia fulgida|Goldsturm|Black-eyed Susan|PE|2|2|mo|m||G|Y|
Salvia greggii|Amethyst Lips|Autumn sage|PE|2|2|mo|f||G|M|
Salvia greggii|Furman's Red|Autumn sage|PE|2|2|mo|f||G|R|
Salvia microphylla|Hot Lips|Littleleaf sage|PE|3|3|mo|f||G|R|
Salvia nemorosa|Marcus|Meadow sage|PE|1|1|mo|f||G|P|
Salvia nemorosa|May Night|Meadow sage|PE|2|2|mo|f||G|P|
Salvia greggii|Mirage Salmon|Autumn sage|PE|2|2|mo|f||G|C|
Scabiosa columbaria|Butterfly Blue|Pincushion flower|PE|1|1|mo|f||G|LV|
Scabiosa columbaria|Pink Lemonade|Pincushion flower|PE|1|1|mo|f||G|PK|
Leucanthemum x superbum|Lacrosse|Shasta daisy|PE|2|2|mo|m||G|W|
Leucanthemum x superbum|Snow Lady|Shasta daisy|PE|1|1|mo|m||G|W|
Sidalcea malviflora||Checkermallow|PE|2|3|cl|f|nw|G|PK|Native
Solidago canadensis||Canada goldenrod|PE|2|4|cl|f|nw|G|Y|Native; spreads
Stachys monieri|Hummelo|Betony|PE|2|2|mo|f||G|M|
Tellima grandiflora||Fringecup|PE|2|2|mo|m|nw|G|W|Native woodland perennial
Tolmiea menziesii||Piggyback plant|PE|2|1|mo|m|nw|G|-|Native
Tradescantia|Concord Grape|Spiderwort|PE|2|2|cl|f||BL|P|
Tradescantia|Merlot Clusters|Spiderwort|PE|2|2|cl|f||G|PK|
Tradescantia||Spiderwort|PE|2|2|cl|f||G|B|
Trillium ovatum||Western trillium|PE|1|1|mo|c|nw|G|W|Native
Vancouveria hexandra||Inside-out flower|GC|2|1|ma|f|nw|G|W|Native woodland groundcover
Verbena|Homestead Hot Pink|Verbena|GC|2|1|ma|f||G|HP|
Achlys triphylla||Vanilla leaf|GC|2|1|ma|c|nw|G|W|Native
Maianthemum racemosum||False Solomon's seal|PE|2|2|cl|c|nw|G|W|Native
Zantedeschia aethiopica|Gigantea|Calla lily|PE|3|4|ro|c||G|W|
Allium|Blue Eddy|Ornamental onion|PE|1|1|cl|f||BL|LV|
# ---- Grasses, sedges and rushes ----
Acorus gramineus|Ogon|Golden sweet flag|GR|1|1|cl|f|e|GO|-|
Calamagrostis x acutiflora|Karl Foerster|Feather reed grass|GR|2|5|cl|f||G|#d9c08a|
Carex|Evergold|Sedge|GR|2|1|cl|f|e|GO|-|
Carex|Ice Dance|Sedge|GR|2|1|cl|f|e|VA|-|
Carex obnupta||Slough sedge|GR|3|4|cl|f|enw|DG|-|Native; wet sites
Carex praegracilis||Clustered field sedge|GR|2|1|cl|f|en|G|-|Native; lawn alternative
Carex testacea||Orange New Zealand sedge|GR|2|2|cl|f|e|CO|-|
Carex tumulicola||Foothill sedge|GR|2|1|cl|f|enw|G|-|Native
Carex densa||Dense sedge|GR|2|2|cl|f|nw|G|-|Native; wet prairies
Cortaderia selloana||Pampas grass (pink)|GR|6|8|cl|f|ei|G|PK|Invasive on the Oregon coast
Cortaderia selloana|White|Pampas grass|GR|6|8|cl|f|ei|G|W|Invasive on the Oregon coast
Danthonia californica||California oatgrass|GR|1|2|cl|f|nw|G|-|Native prairie grass
Deschampsia cespitosa||Tufted hairgrass|GR|2|2|cl|f|nw|G|#d9c08a|Native; wet prairies
Elymus glaucus||Blue wildrye|GR|2|3|cl|f|nw|BL|-|Native
Equisetum hyemale||Horsetail|GR|2|3|cl|f|enw|DG|-|Native; very aggressive spreader, contain it
Festuca roemeri||Roemer's fescue|GR|1|2|cl|f|enw|BL|-|Native prairie bunchgrass
Hakonechloa macra|Aureola|Japanese forest grass|GR|2|1|cl|f||GO|-|
Hakonechloa macra|All Gold|Japanese forest grass|GR|2|1|cl|f||GO|-|
Helictotrichon sempervirens||Blue oat grass|GR|2|2|cl|f|e|BL|-|
Juncus effusus||Common rush|GR|2|3|cl|f|enw|DG|-|Native; wet sites
Juncus patens||California gray rush|GR|2|2|cl|f|en|BL|-|Native
Liriope muscari|Big Blue|Lilyturf|GR|1|1|cl|f|e|DG|LV|
Liriope gigantea||Giant lilyturf|GR|2|2|cl|f|e|DG|LV|
Liriope muscari|Lilac Beauty|Lilyturf|GR|1|1|cl|f|e|DG|LV|
Liriope muscari|Monroe White|Lilyturf|GR|1|1|cl|f|e|DG|W|
Liriope spicata|Silver Dragon|Creeping lilyturf|GR|1|1|cl|f|e|VA|LV|
Liriope spicata||Creeping lilyturf|GR|1|1|cl|f|e|DG|LV|
Miscanthus sinensis|Gracillimus|Maiden grass|GR|4|6|cl|f||G|#d9c08a|
Miscanthus sinensis|Little Kitten|Maiden grass|GR|2|3|cl|f||G|#d9c08a|
Miscanthus sinensis|Little Zebra|Zebra grass|GR|3|4|cl|f||VA|#d9c08a|
Miscanthus sinensis|Morning Light|Maiden grass|GR|4|5|cl|f||VA|#d9c08a|
Miscanthus sinensis|Purpurascens|Flame grass|GR|3|4|cl|f||G|#d9c08a|
Miscanthus sinensis|Strictus|Porcupine grass|GR|4|6|cl|f||VA|#d9c08a|
Miscanthus sinensis|Variegatus|Variegated maiden grass|GR|4|5|cl|f||VA|#d9c08a|
Miscanthus sinensis|Yaku Jima|Maiden grass|GR|3|4|cl|f||G|#d9c08a|
Ophiopogon japonicus||Mondo grass|GR|1|1|cl|f|e|DG|-|
Ophiopogon japonicus|Nana|Dwarf mondo grass|GC|1|1|ma|f|e|DG|-|
Ophiopogon planiscapus|Nigrescens|Black mondo grass|GR|1|1|cl|f|e|#2c2a33|-|
Panicum virgatum|Shenandoah|Switchgrass|GR|2|4|cl|f||PU|-|
Pennisetum alopecuroides|Burgundy Bunny|Fountain grass|GR|1|1|cl|f||PU|-|
Pennisetum alopecuroides|Hameln|Fountain grass|GR|2|2|cl|f||G|#e2d4b0|
Schoenoplectus (Scirpus) microcarpus||Small-fruited bulrush|GR|2|3|cl|f|nw|G|-|Native; wet sites
Sesleria autumnalis|Greenlee|Moor grass|GR|2|1|cl|f||YG|-|
Nassella (Stipa) tenuissima||Mexican feather grass|GR|2|2|cl|f|i|#c9bf7a|-|Self-seeds aggressively
Cymbopogon citratus||Lemongrass|GR|2|3|cl|f||LG|-|Tender; treat as annual
# ---- Ferns ----
Polystichum munitum||Western sword fern|FE|3|3|fe|c|enw|DG|-|Native
Blechnum spicant||Deer fern|FE|2|2|fe|f|enw|DG|-|Native
Athyrium filix-femina||Lady fern|FE|3|3|fe|f|nw|LG|-|Native
Adiantum aleuticum||Western maidenhair fern|FE|2|2|fe|f|nw|LG|-|Native
Polypodium glycyrrhiza||Licorice fern|FE|1|1|fe|f|enw|G|-|Native; grows on mossy trunks
Matteuccia struthiopteris|The King|Ostrich fern|FE|3|4|fe|f||LG|-|
# ---- Groundcovers ----
Ajuga reptans|Bronze Beauty|Bugleweed|GC|2|1|ma|m|e|PU|B|
Arctostaphylos uva-ursi|Massachusetts|Kinnikinnick|GC|5|1|ma|f|en|DG|PK|Native
Delosperma cooperi||Ice plant|GC|2|1|ma|f|e|G|M|
Isotoma fluviatilis||Blue star creeper|GC|1|1|ma|f|e|G|B|
Mentha requienii||Corsican mint|GC|1|1|ma|f|e|LG|-|
Muehlenbeckia axillaris|Nana|Creeping wire vine|GC|2|1|ma|f|e|DG|-|
Pachysandra terminalis||Japanese spurge|GC|2|1|ma|m|e|DG|W|
Rubus calycinoides (pentalobus)||Creeping raspberry|GC|4|1|ma|m|e|DG|-|
Sagina subulata||Irish moss|GC|1|1|ma|f|e|LG|-|
Sagina subulata|Aurea|Scotch moss|GC|1|1|ma|f|e|GO|-|
Sedum|Baby Tears|Stonecrop|GC|1|1|ma|f|e|LG|Y|
Sedum spurium|Dragon's Blood|Stonecrop|GC|2|1|ma|f|e|PU|R|
Sedum rupestre|Angelina|Stonecrop|GC|2|1|ma|f|e|GO|Y|
Sedum oreganum||Oregon stonecrop|GC|1|1|ma|f|en|G|Y|Native
Sedum spathulifolium||Broadleaf stonecrop|GC|1|1|ma|f|enw|BL|Y|Native
Sedum|Autumn Charm|Stonecrop|PE|2|1|mo|m||VA|PK|
Sempervivum||Hens and chicks|SU|1|1|ro|c|e|BL|-|
Thymus pseudolanuginosus||Woolly thyme|GC|2|1|ma|f|e|SI|PK|
Thymus serpyllum|Elfin|Creeping thyme|GC|1|1|ma|f|e|G|PK|
Thymus|Highland Cream|Creeping thyme|GC|2|1|ma|f|e|VA|-|
Thymus serpyllum|Pink Chintz|Creeping thyme|GC|2|1|ma|f|e|G|PK|
Thymus serpyllum|Coccineus|Red creeping thyme|GC|2|1|ma|f|e|G|M|
Vinca minor|Bowles|Periwinkle|GC|3|1|ma|m|ei|DG|B|Invasive in PNW woodlands
Viola labradorica||Labrador violet|GC|1|1|ma|f||PU|LV|
Viola sempervirens||Evergreen violet|GC|1|1|ma|f|enw|DG|Y|Native
# ---- Vines ----
Clematis armandii||Evergreen clematis|VI|10|20|op|c|e|DG|W|
Hydrangea anomala petiolaris||Climbing hydrangea|VI|10|30|op|c||G|W|
Lonicera ciliosa||Orange honeysuckle|VI|6|15|op|m|nw|G|O|Native
Parthenocissus tricuspidata||Boston ivy|VI|20|40|op|c||G|-|
Fallopia (Polygonum) aubertii||Silver lace vine|VI|15|25|op|m|i|G|W|Rampant; can escape
Trachelospermum jasminoides||Star jasmine|VI|6|12|op|m|e|DG|W|
Vitis|Einset Seedless|Grape|VI|8|8|op|c||G|-|Red seedless
Vitis|Himrod|Grape|VI|8|8|op|c||G|-|Green seedless
Vitis|Thompson (Monukka)|Grape|VI|8|8|op|c||G|-|Black seedless
Vitis|Niagara|Grape|VI|8|8|op|c||G|-|
Vitis|Vanessa|Grape|VI|8|8|op|c||G|-|Red seedless
Vitis|Venus|Grape|VI|8|8|op|c||G|-|Black seedless
Wisteria frutescens|Amethyst Falls|American wisteria|VI|8|20|op|f||G|LV|
Wisteria|Blue Moon|Wisteria|VI|10|25|op|f||G|LV|
Wisteria|Caroline|Wisteria|VI|10|25|op|f||G|LV|
# ---- Succulents and spiky plants ----
Agave|Spaghetti Strap (A. geminiflora)|Agave|SU|2|2|ro|f|e|G|-|
Hesperaloe parviflora||Red yucca|SU|3|3|ro|f|e|BL|R|
Hesperaloe parviflora|Yellow Sun|Yellow yucca|SU|3|3|ro|f|e|BL|Y|
Phormium|Amazing Red|New Zealand flax|SU|3|3|ro|c|e|PU|-|
Phormium|Chocolate Baby|New Zealand flax|SU|2|2|ro|c|e|PU|-|
Phormium|Platt's Black|New Zealand flax|SU|2|2|ro|c|e|#2c2a33|-|
Phormium|Sundowner|New Zealand flax|SU|4|5|ro|c|e|CO|-|
Phormium|Tom Thumb|New Zealand flax|SU|2|2|ro|c|e|G|-|
Phormium|Yellow Wave|New Zealand flax|SU|3|3|ro|c|e|GO|-|
Yucca filamentosa|Color Guard|Adam's needle|SU|3|2|ro|c|e|GO|W|
Yucca rostrata|Sapphire Skies|Beaked yucca|SU|3|6|ro|f|e|BL|W|
Yucca rostrata||Beaked yucca|SU|3|6|ro|f|e|BL|W|
# ---- Bamboo ----
Fargesia rufa|Green Screen|Clumping bamboo|BA|5|10|co|f|e|LG|-|Clumping; non-invasive
Fargesia scabrida||Orange stem bamboo|BA|5|12|co|f|e|LG|-|Clumping; non-invasive
# ---- Fruit ----
Malus domestica|Gala|Apple (semi-dwarf)|FR|12|15|mo|m||G|W|
Malus domestica|Honeycrisp|Apple (semi-dwarf)|FR|12|15|mo|m||G|W|
Malus domestica|Blushing Delight|Columnar apple|FR|2|10|co|m||G|W|
Malus domestica|Combination (multi-graft)|Apple|FR|12|15|mo|m||G|W|
Malus domestica|Espalier (6 varieties)|Espalier apple|FR|8|6|la|m||G|W|
Pyrus communis||Pear|FR|12|18|mo|m||G|W|
Pyrus pyrifolia|Hosui|Asian pear|FR|12|15|mo|m||G|W|
Pyrus communis|Magness|Pear|FR|12|18|mo|m||G|W|
Pyrus|Combination (multi-graft)|Pear|FR|12|15|mo|m||G|W|
Prunus|Combination cherry|Cherry|FR|12|15|mo|m||G|W|
Prunus salicina|Santa Rosa|Plum|FR|12|15|mo|m||G|W|
Prunus cerasifera|Hollywood|Purple leaf plum|FR|12|15|mo|m||PU|PK|
Prunus|Combination plum|Plum|FR|12|15|mo|m||G|W|
Ficus carica|Desert King|Fig|FR|12|12|op|c||G|-|
Ficus carica|Lattarula|Fig|FR|12|12|op|c||G|-|
Ficus carica|Oregon Prolific|Fig|FR|12|12|op|c||G|-|
Ficus carica|Texas Everbearing|Fig|FR|10|10|op|c||G|-|
Diospyros kaki|Fuyu|Persimmon|FR|15|20|mo|c||G|-|
Citrus x meyeri||Meyer lemon|FR|4|6|mo|m|e|DG|W|Container; protect from frost
Vaccinium corymbosum||Blueberry|FR|4|5|mo|f||G|W|
Rubus idaeus||Raspberry|FR|3|5|va|m||G|-|
Rubus|Thornless blackberry|Blackberry|FR|4|5|va|m||G|W|
Rheum x hybridum|Canadian Red|Rhubarb|PE|3|3|ro|c||G|-|

# ---- Crape myrtles and witch hazel ----
Lagerstroemia|Arapaho|Crape myrtle|TD|15|20|va|m|os|G|R|
Lagerstroemia|Biloxi|Crape myrtle|TD|15|25|va|m|os|G|PK|
Lagerstroemia indica|Centennial Spirit|Crape myrtle|TD|10|15|va|m|os|G|R|
Lagerstroemia indica|Cherokee|Crape myrtle|TD|10|12|va|m|os|G|R|
Lagerstroemia indica|Dynamite|Crape myrtle|TD|12|15|va|m|os|G|R|
Lagerstroemia|Infinitini Brite Pink|Dwarf crape myrtle|SD|3|3|mo|m||G|HP|
Lagerstroemia|Muskogee|Crape myrtle|TD|15|25|va|m|os|G|LV|
Lagerstroemia|Natchez|Crape myrtle|TD|20|25|va|m|os|G|W|Cinnamon bark
Lagerstroemia indica|Pink Velour|Crape myrtle|TD|8|10|va|m|os|PU|HP|
Lagerstroemia indica|Red Rocket|Crape myrtle|TD|12|20|va|m|os|G|R|
Lagerstroemia|Sioux|Crape myrtle|TD|10|15|va|m|os|G|HP|
Lagerstroemia|Tuscarora|Crape myrtle|TD|15|20|va|m|os|G|C|
Lagerstroemia|Tuskegee|Crape myrtle|TD|15|20|va|m|os|G|HP|
Lagerstroemia indica|Twilight|Crape myrtle|TD|15|20|va|m|os|G|P|
Lagerstroemia|Catawba|Crape myrtle|TD|10|15|va|m|os|G|P|
Lagerstroemia|Fantasy|Crape myrtle|TD|15|25|va|m|os|G|W|
Lagerstroemia|Pecos|Crape myrtle|TD|8|10|va|m|os|G|PK|
Lagerstroemia|Hopi|Crape myrtle|SD|7|8|mo|m|s|G|PK|
Lagerstroemia|Wichita|Crape myrtle|TD|12|20|va|m|os|G|LV|
Hamamelis x intermedia|Arnold Promise|Witch hazel|TD|15|15|va|m|o|G|Y|Fragrant winter flowers
`;

export const COLOR_TOKENS = { G: '#6f8b45', DG: '#3f5f32', LG: '#8fae4a', YG: '#a9b84a', GO: '#c9b33a', PU: '#6b3a4a', RD: '#9a4a32', BL: '#7f9aa0', SI: '#a3ab95', VA: '#b9c48f', BZ: '#8a6a3a', CO: '#c8794a' };
export const BLOOM_TOKENS = { PK: '#ec9cbc', HP: '#dc4b8f', R: '#cc3a3e', W: '#f1ead2', P: '#8a6cc6', LV: '#ab9ad8', B: '#7090da', Y: '#f2cf3c', O: '#f2913f', M: '#b8407a', C: '#f2876c', BU: '#7a2a4a' };
export const CATEGORIES = { TD: 'Deciduous trees', TE: 'Evergreen trees', TC: 'Conifers', TP: 'Palms', SD: 'Deciduous shrubs', SE: 'Evergreen shrubs', SC: 'Dwarf conifers', PE: 'Perennials', GR: 'Grasses, sedges and rushes', FE: 'Ferns', GC: 'Groundcovers', VI: 'Vines', SU: 'Succulents and spiky plants', BA: 'Bamboo', FR: 'Fruit and edibles' };
