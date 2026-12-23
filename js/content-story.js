/* ===== content-story.js —— 守灯法师的会话脚本（12-20 一期 + 故事《雾里的旧城》接入） =====
 * 纯数据 + 抽段规则（不现编一句话）：
 *   开局（按本局季节）/ 每一间房（本季×本幕×第几步的底景句 + 房型句）/ 商店搭话 / 奇遇搭话 /
 *   主线七拍（地图上按幕触发：开场、第一幕后、老人坦白、老人牺牲、岔路口老法师、结算黎明）/
 *   12 个 Boss 的战后残影（按本局抽到的 Boss，第一幕→第二幕开头、第二幕→第三幕开头、第三幕→结算）。
 * 写作规矩（见《守卫者-会话框方案.md》）：
 *   好词好句、初中/高中作文水平：用词准确鲜活，动词要有画面，叠词与四字词点到为止（一句最多一个成语），
 *   一句一个画面，可读可记；不堆砌辞藻、不生僻、不绕弯子、不抒情不升华；
 *   只写画面里真有的东西（季节、天色、三座石门、石板路、屋顶与窗灯、城墙与城堡、松树与落叶）；
 *   不写操作提示、不写"多么……"；老人和守灯法师的话要短；Boss 只写"退回雾里"，不写"死了"。
 * 本文件的键名与游戏对得上：
 *   season：summer / autumn / spring / winter（game3d SEASON_LIST）
 *   act：1 白天（午后偏西）/ 2 黄昏 / 3 入夜（game3d TOD_BY_ACT）
 *   step：0/1/2 为本幕前三间房，3 为 Boss 房（rooms.js S.step）
 *   room：battle / elite / boss / chest / shop / event（rooms.js ROOM_TYPES）
 *   event：fountain / fox / dice / elder / mushroom / campfire（rooms.js EVENTS）
 *   boss：rooms.js/main.js 的 12 个 Boss kind（golem / ogre_chief / dire_wolf / stag_lord /
 *         phoenix / frost_jotun / spider_queen / stone_idol / ancient_dragon / dragon / buried_king / bone_giant）
 */
(function () {
  'use strict';

  /* ---------- 开局（地图第一幕出发前，按本局季节） ---------- */
  const OPENING = {
    summer: '傍晚的风从三座石门那边徐徐吹来，暖烘烘的，裹着青草的清香。城里的灯还未点亮，青石板路曲曲折折，一直铺到城门脚下。',
    autumn: '风从北边的山口灌进来，凉丝丝的，夹着干草和柴火的气味。路边晾晒的干草被卷起一小把，打着旋儿，顺着石板路滚向远处。',
    spring: '春风软绵绵的，带着湿泥土和青草的芬芳。路旁的树枝抽出嫩绿的新芽，草尖上挂着晶莹的水珠，被阳光一照，亮闪闪的。',
    winter: '雪是午后落下来的，起初只有零星几粒，悄无声息地融在瓦片上。远处三座石门静静伫立，门框上已积了薄薄一层白。',
  };
  const OPENING_SCENE = [
    { who: 'narrator', text: '雾又来的时候，城里的灯刚点亮。阿岚把铜灯举过头顶，风一吹，灯焰矮了半截，又倔强地立直。' },
    { who: 'elder', text: '风大，灯放低些。' },
    { who: 'self', text: '放低了，照不见门。' },
    { who: 'elder', text: '先看清，再出手。看得仔细，灯才亮得长久。' },
  ];

  /* ---------- 天候开场（12-22）：按本局天候再补一句旁白，季节 × 天候 = 20 种开场 ---------- */
  const WEATHER_OPEN = {
    clear: '天空洗得干干净净，远处的屋顶和树梢都看得清清楚楚，连石门顶上停着的麻雀都数得清。',
    wind: '山风一阵紧似一阵，从门洞里穿过去，嗡嗡地响。路边的野草被压弯了腰，齐齐地贴在地上。',
    mist: '薄雾从河谷那头漫过来，像一层轻纱，贴着地面缓缓飘动，石板路只看得清眼前几步。',
    star: '天色清亮，云一丝也没有。风轻轻掠过树梢，叶子沙沙作响，像在低声说话。',
    snow: '雪片慢悠悠地落下来，落在肩头，落在灯罩上，一眨眼就化成了晶亮的小水点。',
  };

  /* ---------- 同行者（12-22）：每局随机一位新街坊，开场搭一句、结算再收一句 ---------- */
  const COMPANIONS = [
    { who: 'boatman', open: '河边那只小木船，是我一桨一桨摇过来的。雾再大，岸上的灯我还认得。',
      win: '天亮了，我渡你们过河——这回船上坐的，都是要回家的人。', lose: '船还在，灯没灭。明晚我还在这埠头等。' },
    { who: 'watchman', open: '我守了半辈子门。你举灯照门，我就在门边替你听脚步声。',
      win: '鸡叫了，我守的这份差事，总算能歇上一晚。', lose: '雾总是会退的。灯别灭，明晚接着守。' },
    { who: 'baker', open: '炉子还热着，我揣了几块面饼。守到后半夜，垫垫肚子。',
      win: '天亮了，头一炉面包正好出炉，先给守门的人留一个。', lose: '饼还温着。吃完歇口气，明晚再来。' },
    { who: 'weaver', open: '我在河边织线。线头攥在手里，走到哪儿都不算迷路。',
      win: '线织到头了，桥也接上了——你瞧，对岸的灯亮了。', lose: '线还在手里，没断。那就从今晚接着织。' },
  ];

  /* ---------- 底景句：季 × 幕 × 第几间（每幕 4 句：前三间各一句，Boss 房一句） ---------- */
  const BASE = {
    summer: {
      1: [
        '日头偏西，风从山口涌来，裹着一股暑气。青石板被晒得滚烫，走上去直烫脚心。',
        '树影被夕阳拉得老长，斜斜地铺在路旁，走进树荫里，暑气顿时消散了大半。',
        '屋前屋后的树叶层层叠叠，绿得发亮，风一过，便哗啦啦地响成一片。',
        '夕阳沉到城堡背后，余晖给三座石门镶上一道金边，门上的光一点点亮了起来。',
      ],
      2: [
        '夕阳沉进树林后头，半边天烧成了橘红色，草地也一寸寸暗了下去。',
        '屋里亮起第一盏灯，暖暖的光从窗缝里漏出来，在门槛上铺了小小一方。',
        '白日里的暑气还没散尽，草丛间闷闷的，石板路上浮着一层薄雾，像蒙了轻纱。',
        '三座石门次第亮起光来，一圈叠着一圈，比天边的晚霞还要耀眼。',
      ],
      3: [
        '夜色浓了，城里的灯一盏接一盏亮起，柔和的光把草地映得绿莹莹的。',
        '夜风拂过树梢，千万片叶子沙沙作响，窗上的灯影也跟着轻轻摇曳。',
        '草丛里的虫声忽然歇了，四下里静得出奇，连灯芯“啪”的一声轻响都听得一清二楚。',
        '三座石门的光交织在石板路上，一道红，一道蓝，一道紫，把前路照得清清楚楚。',
      ],
    },
    autumn: {
      1: [
        '秋风从北边山口灌进来，带着干草和柴火的香气，拂在脸上凉丝丝的。',
        '城墙根的野草一齐向南倒伏，几片碎叶贴着地面，被风推着骨碌碌往前跑。',
        '树林一片接一片换了金黄，又慢慢转成深褐，落叶铺了一地，踩上去沙沙作响。',
        '最远的林子已暗成一团墨色，三座石门静静立着，其中一扇“吱呀”轻响了一声。',
      ],
      2: [
        '夕阳斜照在屋顶上，把屋影拉得又细又长，一直伸到石板路中央。',
        '风卷着落叶从路口掠过，一路打着旋儿，墙上的树影也跟着晃个不停。',
        '天色一层层暗下来，屋顶的红瓦、林间的黄叶，都笼上一层温柔的暖色。',
        '最后一缕阳光落在城堡的塔尖，三座石门的门框上，随即亮起一圈细细的银光。',
      ],
      3: [
        '夜幕四合，城里的窗户次第亮起，暖黄的灯光洒在石板路上，映出一小片光晕。',
        '夜风转凉，卷着干枯的落叶擦过地面，沙沙地响，走几步便停一停。',
        '远处的树林融进了夜色，只剩塔上的灯还亮着，把长长的影子投在地上。',
        '三座石门的光在夜色里格外清亮，连石板缝里没扫净的落叶都照得根根分明。',
      ],
    },
    spring: {
      1: [
        '春风软绵绵的，裹着湿泥土和青草的芬芳，拂在脸上暖融融的。',
        '路边冒出一层嫩绿，草尖上挂着晶莹的露珠，被太阳一照，亮晶晶的。',
        '林子里的野花一簇簇开了，风轻轻一吹，花瓣便纷纷扬扬落在石板路上，东一片，西一片。',
        '夕阳西斜，云朵被照得通亮，三座石门静静伫立，门缝里沁出一丝丝淡淡的薄雾。',
      ],
      2: [
        '黄昏来得慢悠悠的，天边由乳白渐渐染成浅粉，屋墙也披上一层柔和的暖光。',
        '晚风沁着凉意，草叶上的湿气袅袅升起，石板路湿润润的，像刚下过一场小雨。',
        '天色暗了下来，屋里的灯次第点亮，灯光从窗口漫出来，把门前草地照得亮堂堂的。',
        '三座石门的光一圈圈荡漾开来，映在潮湿的石板路上，水光点点，轻轻晃动。',
      ],
      3: [
        '入夜后起了薄雾，城里的灯光在雾里晕开，散成一圈又一圈朦胧的光。',
        '夜风带着凉意和阵阵草香，草叶上又凝了一层露水，踩上去微微打滑。',
        '雾气更浓了，塔上的灯像裹在一团白纱里，忽明忽暗，看不真切。',
        '石门的光穿过薄雾，在潮湿的地面上洒下三片霞光，一片红，一片蓝，一片紫。',
      ],
    },
    winter: {
      1: [
        '雪越下越密，屋顶和树梢都盖上了棉絮般的白，石板路被掩去一半，只露出几道灰线。',
        '风紧了，雪粒横着打过来，落在脸上生疼，呼出的气立刻凝成一团白雾。',
        '松枝被雪压弯了腰，白得有些发青，三座石门上积了寸许厚的雪，门缝里漏出一点暖光。',
        '日头偏西，天色灰蒙蒙的，雪地却亮得晃眼，三座石门像三位披着白斗篷的哨兵。',
      ],
      2: [
        '黄昏时天色压得很低，乌云沉甸甸的，屋顶上的积雪又厚了一层，白得刺眼。',
        '风小了，雪花从屋檐角一片片飘落，落在石板路上，悄无声息，转眼就化了。',
        '暮色渐浓，屋里的灯亮了，雪地被照出一小块一小块的暖黄，像撒了一地碎金。',
        '石门上的积雪被里面的光映得透亮，像三盏立在雪地里的灯，远远就能望见。',
      ],
      3: [
        '入夜后雪停了，屋顶上的积雪又厚了一圈，四下静得能听见雪从屋檐滑落，“扑”的一声轻响。',
        '大雪把一切声响都盖住了，只有灯光下的雪片，还在一片一片、慢悠悠地往下飘。',
        '夜里又起了风，屋顶的雪粉被高高扬起，在灯光里打着转儿，像无数细碎的星子。',
        '三座石门上结满了霜花，门缝里丝丝往外冒着白气，像有人在里面呵着气。',
      ],
    },
  };

  /* ---------- 房型句（按房间类型，袋抽；每类 3 条） ---------- */
  const ROOM_LINE = {
    battle: [
      '石门那边的野草齐刷刷伏了下去，石板路上滚过几粒小石子，嗒嗒作响。',
      '风还未停，路的那头传来一阵响动，忽轻忽重，一步一步朝这边逼近。',
      '石板路的尽头腾起一小团灰，灰里隐约露出两只尖耳朵，一晃又不见了。',
    ],
    elite: [
      '石阶那头响起沉重的脚步声，不紧不慢，每一步都踏得石板微微发颤。',
      '路上的小石子先跳了起来，一下，又一下——来者不止一个，个头也不小。',
      '墙角的影子忽然高了一截——来的这位，比寻常的怪要沉、要稳。',
    ],
    boss: [
      '其中一座石门缓缓亮起，光芒刺眼，门缝里透出的光把石板路照得雪白。',
      '石门那头骤然安静下来，静得能听见门轴转动时“嘎吱”一声——有东西要出来了。',
      '门缝里的光亮得发白，又猛地一暗，像有人在那头吸了一口气。',
    ],
    chest: [
      '路边蹲着一只半人高的木箱，铁角锈得发红，锁扣却完好无损，仿佛专程等着人来开启。',
      '岔路口放着一只旧木箱，盖上积了薄薄一层灰，唯独锁眼干干净净，忽然闪过一点亮光。',
      '草丛里露出一个红木角，擦得发亮，旁边还落着几片没人扫的槐树叶。',
    ],
    shop: [
      '路口支着一副旧木架，一摞卡牌、几块青砖和草药码得整整齐齐，摊主挑亮油灯，抬头望了过来。',
      '路边搭着一块旧布棚，油灯下摆着几只小罐和一摞卡牌，有人坐在棚下，慢条斯理地擦着一只铜壶。',
      '棚子下有人轻轻哼着调子，手里摆弄着几串铜钱，叮叮当当地响。',
    ],
    event: [
      '路边的草丛忽然窸窸窣窣动了一下，仿佛有谁早已等在那里。',
      '前方的拐角传来一点异样的响动，细细的，不像是风。',
      '路边的灌木晃了晃，几片叶子飘下来，谁也没看见是谁碰的。',
    ],
  };

  /* ---------- 奇遇句（按事件 id，每类 2 条袋抽；奇遇房用这句顶替房型句） ---------- */
  const EVENT_LINE = {
    fountain: [
      '石缝里沁出一眼清泉，咕嘟咕嘟地冒着泡，水面上浮着一层薄薄的白汽。',
      '清泉从石缝里冒出来，一串串小水泡挤在一起，咕嘟一声破了，又冒出一串。',
    ],
    fox: [
      '路边蹲着一只小狐狸，背着一只鼓鼓囊囊的大包，耳朵一抖一抖，毛茸茸的尾巴尖在地上扫来扫去。',
      '一只小狐狸蹲在路旁，鼻尖一耸一耸，尾巴把地上的落叶扫得沙沙响。',
    ],
    dice: [
      '树荫下摆着一张旧木桌，戴高帽的怪人把骰子摇得哗啦啦响，一双眼睛滴溜溜地盯着你。',
      '木桌上扣着一只粗瓷碗，碗一掀，骰子滴溜溜地转成了一朵小花。',
    ],
    elder: [
      '岔路口立着一位白胡子老法师，袍子上沾满尘土，手里拄着一根磨得油亮的木杖。',
      '白胡子老法师靠在路边的石墩上，木杖往地上一顿，震落了几片草叶。',
    ],
    mushroom: [
      '树根旁钻出几朵发光的蘑菇，一亮一暗，把底下的泥土映成淡淡的蓝色。',
      '树根旁挤着几朵小蘑菇，伞盖一明一暗，把周围的青苔照得发亮。',
    ],
    campfire: [
      '树林边烧着一堆将熄未熄的篝火，火苗舔着枯枝，噼啪作响，烤得脸颊一阵阵发烫。',
      '一堆篝火噼啪作响，火星子往上蹿，一眨眼就融进了夜色里。',
    ],
  };

  /* ---------- 老人 / 守灯法师短句（接在战斗类房间的旁白后，袋抽） ---------- */
  const SHORT = [
    { who: 'elder', text: '听见没有？脚步声乱了，来的不只是一只。' },
    { who: 'elder', text: '别急着出招。等它踩上碎石，看清它往哪边偏。' },
    { who: 'elder', text: '灯还亮着，就说明守得住。' },
    { who: 'elder', text: '盯住它的前爪，先迈哪只，身子就往哪边倾。' },
    { who: 'elder', text: '别光顾着看它凶不凶。看它有多重，走得多慢。' },
    { who: 'elder', text: '风往这边吹。气味从哪边来，它就从哪边来。' },
    { who: 'elder', text: '屏住气，仔细听——踩石板的声响，和踩草地的不一样。' },
    { who: 'elder', text: '害怕是正常的。手别抖，心别慌。' },
    { who: 'elder', text: '别一口气把灯焰用光。留一道，等它走近了再打。' },
    { who: 'elder', text: '它踩碎的瓦片越多，动静越大，就越藏不住身。' },
    { who: 'elder', text: '城墙上的每道裂缝我都认得。补不上的，就点灯照着。' },
    { who: 'elder', text: '今晚的风比昨夜更紧。早点收工。' },
    { who: 'self', text: '我把法杖往身前一横，手心沁出一层薄汗。' },
    { who: 'self', text: '杖头在掌心硌出一道浅痕，我缓缓吐出一口气。' },
    { who: 'self', text: '脚下的石板微微发颤。我默默数着：一步，两步。' },
    { who: 'self', text: '灯火猛地晃了一下。我屏住呼吸，一动也不动。' },
    /* 12-22 第二波：好词好句向（对仗 / 比喻 / 叠词 / 细节动词） */
    { who: 'elder', text: '别慌。心一慌，手就乱；手一乱，灯就斜。' },
    { who: 'elder', text: '听，石子在地上滚。滚得急的，来势就猛；滚得慢的，多半在探头探脑。' },
    { who: 'elder', text: '把灯举稳。光柱照得直，路才看得清。' },
    { who: 'elder', text: '它身上的毛全竖起来了——那是虚张声势，别被它唬住。' },
    { who: 'elder', text: '留神脚下。青石板滑，退也要退得稳。' },
    { who: 'self', text: '我深吸一口气，把铜灯往前送了半尺，光圈一下子铺开了。' },
    { who: 'self', text: '手心的汗把杖柄浸得发滑，我把手指一根一根扣紧了。' },
    { who: 'self', text: '雾在脚边打着旋儿，像一条条数不清的小尾巴。' },
    { who: 'self', text: '灯焰“噗”地跳了一下，又稳稳地立住，把我的影子投在石板路上。' },
    { who: 'self', text: '我侧耳听着，连自己的心跳都数得清。' },
  ];

  /* ---------- 商店 / 奇遇里的搭话（随故事《雾里的旧城》的角色） ---------- */
  const SHOP_TALK = [
    '坛子刚开，新酿的，不烈。你守了一下午，闻闻就知道。',
    '城里的灯还亮着，就说明守得住。进来歇口气，再挑点用得上的。',
    '油灯添过了，壶里的茶也热着。坐一会儿，喘口气，听听街上的动静。',
    '挑东西不急，先看合不合手。用得上的，才是好东西。',
  ];
  const EVENT_TALK = {
    elder: [
      '要进雾，先替我把这段城墙补一补。低头看，裂缝就在你脚边。',
      '雾里的墙，比城里的更认人。补得仔细，雾才肯让路。',
      '补墙不难，难的是肯蹲下来，一块砖一块砖地看。',
      '雾里最怕自己先乱了步子。脚跟站稳，再谈往前走。',
    ],
    fox: [
      '我迷路了……你要给我指路，还是看看我包里的好货？',
      '别怕，我闻得到回家的味道。你帮我指路，我就分你一点好东西。',
      '我的大包鼓鼓囊囊，装的可都是宝贝——你指对了路，我送你一样。',
      '别瞧我个头小，这雾里的路，我闭着眼睛也走过好几回。',
    ],
  };
  /* 商店里偶尔换别的街坊搭话（12-22）：新角色在商店露面，不总是阿杏 */
  const SHOP_GUEST = [
    { who: 'watchman', text: '夜里换班，我总来这棚下坐一会儿。灯亮着，摊主就不收我的茶钱。' },
    { who: 'boatman', text: '靠岸歇歇脚。水上的雾比岸上浓，岸上有灯，一照就散。' },
    { who: 'baker', text: '炉子封好了才出来转转。粮食备足，守门的人心里才踏实。' },
    { who: 'weaver', text: '我的线挂在摊子后头，你瞧见没有？织到桥心，就差最后一截了。' },
    { who: 'watchman', text: '你看那边墙头，风一大，灯影就晃。晃归晃，灯掉不下来。' },
    { who: 'baker', text: '面发好了，明早开炉。你们守得住，明早就有热面包吃。' },
    { who: 'watchman', text: '夜里风硬，我把衣领竖起来。守住一盏灯，比什么都强。' },
    { who: 'baker', text: '面团要醒透，急不得。日子也一样，慢慢来。' },
    { who: 'boatman', text: '撑篙看水势，看天也看云。水不急，船就稳。' },
    { who: 'weaver', text: '一根线不算什么，千根万根并在一起，就能搭起一座桥。' },
  ];

  /* ---------- 十二 Boss 的旧城残影（战后旁白 + 一句短话 + 图鉴档案） ----------
     规则：无论抽到谁，战后都不写“死了”，只写“退回雾里”；Boss 是谁不改变主线。 */
  const BOSS_ORDER = ['golem', 'ogre_chief', 'dire_wolf', 'stag_lord', 'phoenix', 'frost_jotun', 'spider_queen', 'stone_idol', 'ancient_dragon', 'dragon', 'buried_king', 'bone_giant'];
  const BOSS = {
    golem: {
      name: '岩石守卫',
      after: '岩石守卫跪下去，没有碎。它肩上的石皮簌簌剥落，露出一排浅浅的刻痕，像谁小时候量过身高。它看了很久，慢慢退回雾里。',
      who: 'self', line: '它不是来拆墙的。它在找自己的门。',
      archive: '会自己走路的城墙：肩上刻着旧城孩子的身高，它一直在找自己的门。',
    },
    ogre_chief: {
      name: '食人魔酋长',
      after: '食人魔酋长放下盾牌——那是一只烤盘。它怀里护着半块冷硬的面包，身上透着淡淡的面粉味。退回雾里时，它回头看了一眼。',
      who: 'elder', line: '他不是要吃人。他怕面包凉了，没人来领。',
      archive: '守着一炉面包的面包师：他怕面包凉了，没人来领。',
    },
    dire_wolf: {
      name: '荒原狼王',
      after: '荒原狼王停住了。它没有扑上来，只低头把一只踩扁的木马推到阿岚脚边。毛上缠着红线，它退回雾里，尾巴夹在两腿间。',
      who: 'self', line: '它的眼睛里没有凶，只有一个怕黑的人。',
      archive: '进雾找弟弟的少年：毛上缠着红线，尾巴夹在两腿间，不是凶，是冷。',
    },
    stag_lord: {
      name: '林间鹿王',
      after: '林间鹿王跃上高处，鹿角上挂着一串小灯，在雾里轻轻摇晃。它回头望了一眼，像在给迷路的人照路，然后慢慢退回雾里。',
      who: 'elder', line: '它顶翻灌木，是在开路。',
      archive: '旧城的巡林人：鹿角挂着小灯，它顶翻灌木，是在给迷路的人开路。',
    },
    phoenix: {
      name: '不死凤凰',
      after: '不死凤凰的火焰一点点暗下去，火光里露出一个模糊的人影，像谁守在火边，一遍遍不肯睡去。火熄了，它退回雾里。',
      who: 'self', line: '它一次次烧起来，像在喊：别睡。',
      archive: '旧城最后一场火的余烬：它一次次烧起来，像有人一遍遍喊“别睡”。',
    },
    frost_jotun: {
      name: '霜巨人',
      after: '霜巨人身上的冰壳“咔”地裂开，露出胸甲上一枚旧城城徽。它没有倒，只是慢慢退回雾里，像还在守一条回家的路。',
      who: 'elder', line: '它不是在拦路。它还守着一条回家的路。',
      archive: '北门守卫：铠甲里结了九年的冰，它还守着一条已经回家的路。',
    },
    spider_queen: {
      name: '蛛后',
      after: '蛛后垂下长丝，一条条丝线落在石板路上，织成桥的经纬。她收起最后一线，悄悄退回雾里，像把一条路留给了后来的人。',
      who: 'self', line: '她织的不是网，是一条回去的路。',
      archive: '旧城织网的姑娘：她织的不是网，是一座桥的经纬。',
    },
    stone_idol: {
      name: '山岭石像',
      after: '山岭石像的裂缝里亮起一点小光，像谁忘了吹灭的一盏灯。它缓缓合上眼，退回石门的雾里，石缝里还留着那点暖。',
      who: 'elder', line: '它只是在等一句：回来吧。',
      archive: '旧城创始人的石像：裂缝里长着一盏小灯，它在等一句“回来吧”。',
    },
    ancient_dragon: {
      name: '远古神龙',
      after: '远古神龙的眼睛被雾蒙住，它却一直跟着铜灯的光盘旋。光圈亮了三圈，它低下头，缓缓退进雾里，像终于认出了回家的路。',
      who: 'elder', line: '跟着灯走，它就认得回家的路。',
      archive: '旧城的天空守卫：眼睛被雾遮住，它一直跟着铜灯，等一盏能认路的灯。',
    },
    dragon: {
      name: '熔岩魔王',
      after: '熔岩魔王身上的火越烧越小，露出底下一块温热的炉砖。它没有再扑上来，只抱着那点余温，慢慢退回雾里。',
      who: 'self', line: '它越愤怒，身上的火越小。',
      archive: '旧城炉火的精灵：它烧得越凶，心里越冷。',
    },
    buried_king: {
      name: '埋葬之王',
      after: '埋葬之王跪了下去。披风落地，铠甲里只剩一副瘦小的骨架，怀里还抱着一把断齿的铜钥匙。',
      who: 'self', line: '你不是王。你也是一个不敢开门的守门人。',
      archive: '借了王披风的最后守门人：它重复的不是命令，是那晚没说出口的对不起。',
    },
    bone_giant: {
      name: '骸骨巨人',
      after: '骸骨巨人的骨头缝里塞着一面旧旗帜，褪了色，却还看得清旧城的纹样。它把旗子扶正，慢慢退回雾里，缝里还卡着几根干草。',
      who: 'elder', line: '它们不是在等敌人。是在等一句：可以回家了。',
      archive: '旧城最后一队守卫：它们站着，不是在等敌人，是在等一句“可以回家了”。',
    },
  };

  /* ---------- 主线固定节拍（全部提前写死，运行时只按幕/步取出） ----------
     act 1 步 0 地图：开场          act 2 步 0 地图：第一幕后（第一幕 Boss 残影 + 木马 + 母亲的声音）
     act 2 步 1 地图：老人坦白      act 3 步 0 地图：老人被雾吞、灯灭、阿岚点灯（含第二幕 Boss 残影）
     act 3 步 1 地图：岔路口老法师   结算：最终 Boss 残影 + 喊名字点灯 + 黎明 */
  function bossLines(kind) {
    const b = kind && BOSS[kind];
    if (!b) return [];
    const out = [{ who: 'narrator', text: b.after }];
    if (b.line) out.push({ who: b.who, text: b.line });
    return out;
  }
  function afterAct1Lines() {
    const kind = lastBoss && lastBoss.act === 1 ? lastBoss.kind : null;
    const lines = bossLines(kind);
    if (kind === 'dire_wolf') {
      lines.push({ who: 'narrator', text: '阿岚把木马捡起来，手指一下僵住——他认得它。' });
    } else {
      lines.push({ who: 'narrator', text: '石门里只剩一地碎石，和一只被踩扁的木马。阿岚把它捡起来，手指一下僵住——他认得它。' });
    }
    lines.push({ who: 'narrator', text: '木马的一条腿用红线缝着。九年前，他坐在那艘小船上，怀里抱的就是它。' });
    lines.push({ who: 'narrator', text: '雾里忽然传来一声很轻的呼唤：“小岚……”' });
    lines.push({ who: 'self', text: '……是母亲的声音。', options: [
      { label: '追进雾里', set: 'chased_mother', lines: [
        { who: 'self', text: '妈——我在这儿！' },
        { who: 'narrator', text: '他向前迈了一步，法杖歪向一边，灯焰燎在手背上，火辣辣地疼。' },
      ] },
      { label: '先问老人', set: 'asked_elder', lines: [
        { who: 'self', text: '先别动。老人，你听——那是不是我娘的声音？' },
        { who: 'narrator', text: '老人没有答话，一把攥住他的手腕，掌心全是冷汗。' },
      ] },
    ] });
    lines.push({ who: 'elder', text: '回来！雾里最会学人说话。你听见的，是它想让你听见的！' });
    return lines;
  }
  const TRUTH_LINES = [
    { who: 'narrator', text: '老人坐在旧城图前，把断齿的铜钥匙放在桌上。三座石门的位置，早被指甲刮得起了毛。' },
    { who: 'elder', text: '我是旧城最后一任守门人。九年前，上头让我在天亮前封死三座门。' },
    { who: 'elder', text: '我封了门。门外还有很多人，他们拍门，喊我的名字。我听见了。' },
    { who: 'self', text: '我父母……也在门外？' },
    { who: 'elder', text: '你娘把你抱上船，求我带你走。我只来得及抓住船绳。' },
    { who: 'self', text: '你教我别猜，要看清。你看了九年，就把这句话藏了九年？' },
  ];
  /* 第一幕那晚的选择（追进雾里 / 先问老人）在这里回一句 */
  function truthLines() {
    const lines = TRUTH_LINES.map(l => Object.assign({}, l));
    if (flag('chased_mother')) lines.push({ who: 'elder', text: '那晚在城门外，你听见你娘的声音，往前迈了半步。我没怪你——换了我，也未必站得住。' });
    else if (flag('asked_elder')) lines.push({ who: 'elder', text: '那晚在城门外，你先回头问了我一句。肯先问一声的人，才守得住门。' });
    return lines;
  }
  function afterAct2Lines() {
    const kind = lastBoss && lastBoss.act === 2 ? lastBoss.kind : null;
    const lines = bossLines(kind);
    lines.push({ who: 'narrator', text: '傍晚，雾从北门的石缝里渗进来。老人举着铜灯挡在城门边，光圈外，雾停住了。' });
    lines.push({ who: 'elder', text: '拿钥匙，开西边的门！别拉我——灯要灭了！' });
    lines.push({ who: 'narrator', text: '雾顺着他的裤腿往上爬，石门轰然合上。缝里只剩一句很轻的话：“小岚……把灯拿稳……”' });
    lines.push({ who: 'narrator', text: '灯灭了。阿岚攥紧火石，划到第四下，搓出一根新灯芯——火苗晃了两下，没有灭。' });
    lines.push({ who: 'narrator', text: '城门外是雾，身后是整座灯城。', options: [
      { label: '守城', set: 'chose_guard', lines: [
        { who: 'self', text: '……城不能没人守。' },
        { who: 'narrator', text: '他回头望了一眼高台，又看向石门缝里那点将熄未熄的光。' },
      ] },
      { label: '进雾救人', set: 'chose_fog', lines: [
        { who: 'self', text: '城要守，人也要救。' },
      ] },
    ] });
    lines.push({ who: 'self', text: '我进去。把他带回来。' });
    return lines;
  }
  const OLDMAGE_LINES = [
    { who: 'narrator', text: '北门外的岔路口，立着一位白胡子老法师。袍角沾着尘土，木杖磨得油亮。' },
    { who: 'oldmage', text: '站住。要进雾，先替我把这段城墙补一补。' },
    { who: 'narrator', text: '雾里透出一截墙影，砖缝正往外冒凉气。阿岚举起法杖，灯焰贴着裂缝慢慢抹过去，裂纹合上了。' },
    { who: 'oldmage', text: '眼睛没被吓花，还行。……这盏灯，灯座缺了一角，是我旧城掌灯台上的。' },
    { who: 'oldmage', text: '旧城的灯不烧油，烧名字。谁还记得那些人，灯就亮着。' },
    { who: 'oldmage', text: '你进去，走到塔下。别急着举杖，先听。听见谁的名字，就喊出来。' },
    { who: 'self', text: '好。' },
  ];
  /* 第二幕那晚的选择（守城 / 进雾救人）在这里回一句 */
  function oldmageLines() {
    const lines = OLDMAGE_LINES.map(l => Object.assign({}, l));
    if (flag('chose_guard')) lines.push({ who: 'oldmage', text: '你昨晚选了守城。守城的人，心里得装着一城人的灯。' });
    else if (flag('chose_fog')) lines.push({ who: 'oldmage', text: '你昨晚要进雾救人。行，雾里不缺胆大的，缺的是能把人带回来的。' });
    return lines;
  }
  function winLines() {
    const kind = lastBoss && lastBoss.act === 3 ? lastBoss.kind : null;
    const lines = bossLines(kind);
    if (kind === 'buried_king') {
      lines.push({ who: 'narrator', text: '阿岚把铜灯放在他面前：“灯给你，门也给你。你自己选。”骨架伸出手，推开了那扇并不存在的门。' });
      lines.push({ who: 'narrator', text: '旧城中央的高塔亮了一下，又暗下去——灯芯太短，还差一样东西。' });
    } else {
      lines.push({ who: 'narrator', text: '高塔上的灯还黑着。阿岚走到塔下，忽然想起老法师的话——旧城的灯不烧油，烧名字。' });
    }
    lines.push({ who: 'narrator', text: '阿岚站在塔下，把名字一个一个喊出来：“阿杏的弟弟——面包师——织桥的姑娘——父亲，母亲——”' });
    lines.push({ who: 'narrator', text: '最后，他喊：“老人——”雾里传来一声熟悉的咳嗽。老人从街角走出来，头发全白了，可他还活着。' });
    lines.push({ who: 'elder', text: '你傻了？名字是能随便喊的？' });
    lines.push({ who: 'narrator', text: '老人把灯芯点燃。火苗腾地窜起，照亮整座旧城；雾像潮水一样退去，门外传来鸡鸣，天快亮了。' });
    lines.push({ who: 'narrator', text: '酒铺门口，母亲站在晨光里，笑着说：“小岚，灯别拿太低，风大。”' });
    if (flag('chose_guard')) lines.push({ who: 'self', text: '我说过，城要守。城还在。' });
    else if (flag('chose_fog')) lines.push({ who: 'self', text: '我进来过，也把他带回来了。' });
    if (companion) lines.push({ who: companion.who, text: companion.win });
    return lines;
  }
  const LOSE_LINES = [
    { who: 'narrator', text: '雾漫过了城门，城里的灯一盏接一盏暗下去。阿岚把铜灯护在怀里，退到了高台边。' },
    { who: 'elder', text: '手别松。明晚，从头再来。' },
    { who: 'narrator', text: '远处三座石门仍静静立着，像在等一个还没看清的答案。' },
  ];
  function loseLines() {
    const lines = LOSE_LINES.slice();
    if (companion) lines.push({ who: companion.who, text: companion.lose });
    return lines;
  }

  /* ---------- 幕间随机小故事（12-22）：每幕第 3 步的地图页抽一条，二选一只改一句回复 ---------- */
  const ROADSIDE = [
    { id: 'bucket', lines: [
      { who: 'narrator', text: '河边的石阶上搁着一只木桶，桶里的水还一晃一晃的，提手却系得松松的，像是谁放下就匆匆走了。' },
      { who: 'narrator', text: '水面上飘着一片黄叶，转了一圈，又转了一圈。', options: [
        { label: '把提手系紧', lines: [
          { who: 'self', text: '我把提手重新打了个结，水一滴也没洒。' },
          { who: 'narrator', text: '风从河面吹过来，桶里的水映了一下石门的影子，又平静了。' },
        ] },
        { label: '朝河那头喊一声', lines: [
          { who: 'narrator', text: '河面空空的，只有雾在动。喊声传出去，又轻手轻脚地回来了。' },
        ] },
      ] },
    ] },
    { id: 'kite', lines: [
      { who: 'narrator', text: '路边的老树枝上挂着一只风筝，翅膀破了一道口子，尾巴上的布条被风吹得一抽一抽的。' },
      { who: 'narrator', text: '树下扔着半截线轴，线还牵着，绷得直直的。', options: [
        { label: '把它取下来', lines: [
          { who: 'self', text: '我踮脚把风筝摘下来，轻轻拍了拍上面的灰。' },
          { who: 'narrator', text: '风筝的竹骨还是好的，补一补，还能飞。' },
        ] },
        { label: '把线轴收好', lines: [
          { who: 'narrator', text: '我把线轴放回树根下，压了块小石头，免得风把它吹走。' },
        ] },
      ] },
    ] },
    { id: 'lantern', lines: [
      { who: 'narrator', text: '屋门口不知什么时候多挂了一盏灯笼，灯纸糊得歪歪扭扭，里头的火苗却烧得很稳。' },
      { who: 'narrator', text: '灯影落在石阶上，一晃一晃的。', options: [
        { label: '替它添一点灯油', lines: [
          { who: 'narrator', text: '火苗一下子蹿高了半寸，把门环照得亮堂堂的。' },
          { who: 'self', text: '不知是谁留下的灯——添了油，就该亮着。' },
        ] },
        { label: '把灯拨正一点', lines: [
          { who: 'narrator', text: '灯笼正了，影子也正了，稳稳地落在门前的石阶上。' },
        ] },
      ] },
    ] },
    { id: 'footprints', lines: [
      { who: 'narrator', text: '石板路上有一串湿脚印，不深不浅，一直通向城门的方向，到半路却忽然断了。' },
      { who: 'narrator', text: '脚印旁边，几粒小石子被踩得翻了个身。', options: [
        { label: '顺着脚印往前走几步', lines: [
          { who: 'narrator', text: '脚印到一棵老松树下就没了。树皮上有几道新划的印子，像是有人在这里停过脚。' },
        ] },
        { label: '蹲下看看印子有多深', lines: [
          { who: 'self', text: '印子很小，是个孩子踩的。鞋底花纹我在城里见过，是面包房那种。' },
        ] },
      ] },
    ] },
    { id: 'bell', lines: [
      { who: 'narrator', text: '雾里传来一声钟响，闷闷的，隔了很久才落定。不多不少，只响了一声。' },
      { who: 'narrator', text: '四下里静得能听见自己的呼吸。', options: [
        { label: '数着再听下一声', lines: [
          { who: 'narrator', text: '第二声没有来。只有风穿过门洞，嗡嗡地响了很久。' },
        ] },
        { label: '问老人听见没有', lines: [
          { who: 'elder', text: '听见了。那是旧城的钟。别回头，往前走。' },
        ] },
      ] },
    ] },
    { id: 'flowers', lines: [
      { who: 'narrator', text: '城墙根下钻出一丛小白花，花瓣上挂着晶莹的水珠，风一吹，齐齐地朝一个方向弯了弯腰。' },
      { who: 'narrator', text: '墙砖缝里，还压着半片旧瓦。', options: [
        { label: '给它们浇点水', lines: [
          { who: 'narrator', text: '水珠滚进花心里，那丛花抖了抖，站得比原先更直了。' },
        ] },
        { label: '摘一朵别在灯柄上', lines: [
          { who: 'self', text: '灯柄上多了一朵小花，走起来一晃一晃的，像有谁跟着。' },
        ] },
      ] },
    ] },
    { id: 'swallow', lines: [
      { who: 'narrator', text: '屋檐下的泥窝里探出三只小燕子，黄黄的嘴巴张得老大，叽叽喳喳地叫个不停。' },
      { who: 'narrator', text: '老燕子衔着一条小虫落下来，翅膀带起的风把窝边的一根草吹得直晃。', options: [
        { label: '搬梯子把草扶正', lines: [
          { who: 'self', text: '我把那根草轻轻一按，泥窝又稳稳当当地结实了。' },
          { who: 'narrator', text: '老燕子绕了两圈，落回窝沿，歪着头看了我一眼。' },
        ] },
        { label: '退远些看它喂食', lines: [
          { who: 'narrator', text: '小燕子们一下子安静下来，三张黄嘴一齐凑到老燕子跟前。' },
          { who: 'self', text: '原来是这么喂大的。' },
        ] },
      ] },
    ] },
    { id: 'cat', lines: [
      { who: 'narrator', text: '水磨旁的石磨盘上，蹲着一只雪白的猫，尾巴尖有节奏地一甩一甩。' },
      { who: 'narrator', text: '它眯着眼听水响，任阳光把背上的毛晒得暖烘烘的。', options: [
        { label: '轻轻摸一摸它', lines: [
          { who: 'narrator', text: '白猫睁开一只眼，喉咙里发出呼噜呼噜的声音，又把眼睛闭上了。' },
        ] },
        { label: '蹲下来看它听什么', lines: [
          { who: 'self', text: '水声哗啦哗啦的，磨盘吱呀吱呀的——它是在数节拍呢。' },
        ] },
      ] },
    ] },
  ];

  /* ============================================================
   * 抽段与触发
   * ============================================================ */
  const STORE_KEY = 'mathguard_story_v1';
  let host = null;
  let openedThisRun = false;
  let beats = {};
  let lastBoss = null;
  let companion = null;      /* 本局随机同行者（新街坊之一） */
  let roadPicks = [];        /* 本局三幕的幕间小故事抽签（三幕不重样） */

  function hash32(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = s + 0x6D2B79F5 | 0;
      let t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  /* 和 3d/game3d.js 的 rebuildAll() 同一算法：同一 runSeed 必得同一季节 */
  function seasonOf(seed) {
    const r = makeRng(((seed >>> 0) ^ hash32('season')) >>> 0);
    const roll = r();
    let acc = 0;
    const list = [['summer', 0.34], ['autumn', 0.28], ['spring', 0.22], ['winter', 0.16]];
    for (const sp of list) { acc += sp[1]; if (roll <= acc) return sp[0]; }
    return 'summer';
  }
  function seasonNow() {
    try {
      if (window.Game3D && Game3D.getWorldInfo) {
        const w = Game3D.getWorldInfo();
        if (w && w.season && BASE[w.season]) return w.season;
      }
    } catch (e) { /* 3D 没开就走 runSeed */ }
    try { if (host && host.runSeed) return seasonOf(host.runSeed()); } catch (e) { /* 兜底 */ }
    return 'autumn';
  }
  function loadStore() {
    try {
      const o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (o && o.v === 1 && o.bags && o.last) {
        if (!o.lore || typeof o.lore !== 'object' || Array.isArray(o.lore)) o.lore = {};
        if (!o.flags || typeof o.flags !== 'object' || Array.isArray(o.flags)) o.flags = {};
        return o;
      }
    } catch (e) { /* 损坏就重来 */ }
    return { v: 1, bags: {}, last: {}, lore: {}, flags: {} };
  }
  function saveStore(st) { try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (e) { /* 忽略 */ } }
  function markLore(kind) {
    if (!kind || !BOSS[kind]) return;
    const st = loadStore();
    if (st.lore[kind]) return;
    st.lore[kind] = 1;
    saveStore(st);
  }
  /* 剧情标记：两处轻选择各记一个字（chased_mother / asked_elder / chose_guard / chose_fog），留给以后用 */
  function markFlag(name) {
    if (!name) return;
    const st = loadStore();
    if (!st.flags || typeof st.flags !== 'object' || Array.isArray(st.flags)) st.flags = {};
    if (st.flags[name]) return;
    st.flags[name] = 1;
    saveStore(st);
  }
  function shuffledIdx(n) {
    const a = [];
    for (let i = 0; i < n; i++) a.push(i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  /* 袋抽：抽过的放袋底、抽完一轮才重洗；跨局不连着两次同一条 */
  function draw(bagName, list) {
    if (!list || !list.length) return null;
    const st = loadStore();
    let bag = st.bags[bagName];
    if (!Array.isArray(bag) || !bag.length) bag = shuffledIdx(list.length);
    let idx = bag.pop();
    if (list.length > 1 && idx === st.last[bagName] && bag.length) {
      const alt = bag.pop(); bag.push(idx); idx = alt;
    }
    st.bags[bagName] = bag; st.last[bagName] = idx;
    saveStore(st);
    return list[idx];
  }
  /* 剧情选择标记（两处主线轻选择 + 以后其它分支） */
  function flag(name) { const st = loadStore(); return !!(st.flags && st.flags[name]); }
  /* 本局天候（main.js 的 weatherKey，经 host.weather() 取） */
  function weatherNow() {
    try { if (host && host.weather) return host.weather() || 'clear'; } catch (e) { /* 兜底 */ }
    return 'clear';
  }
  /* 每局随机一位同行者（跨局不连着同一位） */
  function rollCompanion() {
    const st = loadStore();
    let idx = Math.floor(Math.random() * COMPANIONS.length);
    if (COMPANIONS.length > 1 && idx === st.last.companion) idx = (idx + 1) % COMPANIONS.length;
    st.last.companion = idx; saveStore(st);
    companion = COMPANIONS[idx];
  }
  /* 每局抽 3 条幕间小故事（洗牌取前 3 条，一局三幕不重样） */
  function rollRoadside() {
    roadPicks = shuffledIdx(ROADSIDE.length).slice(0, 3);
  }

  /* ---------- 触发（由 rooms.js / main.js 调） ---------- */
  function onRunStart() {
    openedThisRun = false;
    beats = {};
    lastBoss = null;
    rollCompanion();
    rollRoadside();
    if (window.Dialog) Dialog.hide();
  }
  function onCloseScreen() {
    if (window.Dialog) Dialog.hide();
  }
  function showBeat(name, lines, dock) {
    if (beats[name] || !lines || !lines.length) return;
    beats[name] = true;
    Dialog.show(lines, { dock: dock || 'screen', onPick: (ln, idx, opt) => { if (opt && opt.set) markFlag(opt.set); } });
  }
  function onMap(ctx) {
    if (!window.Dialog || !Dialog.isOn()) return;
    const act = (ctx && ctx.act) || 1, step = (ctx && ctx.step) || 0;
    if (act === 1 && step === 0) {
      if (openedThisRun) return;
      openedThisRun = true;
      const season = seasonNow();
      const lines = [];
      if (OPENING[season]) lines.push({ who: 'narrator', text: OPENING[season] });
      const wx = weatherNow();
      if (WEATHER_OPEN[wx]) lines.push({ who: 'narrator', text: WEATHER_OPEN[wx] });
      if (companion) lines.push({ who: companion.who, text: companion.open });
      for (const ln of OPENING_SCENE) lines.push({ who: ln.who, text: ln.text });
      Dialog.show(lines, { dock: 'screen' });
      return;
    }
    if (act === 2 && step === 0) { showBeat('after1', afterAct1Lines()); return; }
    if (act === 2 && step === 1) { showBeat('truth', truthLines()); return; }
    if (act === 3 && step === 0) { showBeat('after2', afterAct2Lines()); return; }
    if (act === 3 && step === 1) { showBeat('oldmage', oldmageLines()); return; }
    if (step === 2) {
      /* 幕间随机小故事：每幕一条（一局三条不重样），二选一只改一句回复 */
      const story = ROADSIDE[roadPicks[(act - 1) % ROADSIDE.length]];
      if (story) { showBeat('road' + act, story.lines); return; }
    }
    Dialog.hide();
  }
  function onEnterRoom(type, ctx) {
    if (!window.Dialog || !Dialog.isOn()) return;
    const season = seasonNow();
    const act = (ctx && ctx.act) || 1, step = (ctx && ctx.step) || 0;
    const A = (BASE[season] && BASE[season][act] && BASE[season][act][step]) || '';
    let B = '';
    if (type === 'event') {
      const evl = ctx && ctx.eventId && EVENT_LINE[ctx.eventId];
      if (evl) {
        const pool = Array.isArray(evl) ? evl : [evl];
        B = draw('evt_' + ctx.eventId, pool) || pool[0];
      } else B = draw('event', ROOM_LINE.event);
    } else if (ROOM_LINE[type]) {
      B = draw(type, ROOM_LINE[type]);
    }
    const lines = [];
    if (A || B) lines.push({ who: 'narrator', text: A + B });
    if (type === 'shop') {
      /* 商店里有阿杏，也常来过路的新街坊（守夜人 / 船夫 / 面包师 / 织桥姑娘） */
      if (Math.random() < 0.55) {
        const t = draw('shopTalk', SHOP_TALK);
        if (t) lines.push({ who: 'axing', text: t });
      } else {
        const g = draw('shopGuest', SHOP_GUEST);
        if (g) lines.push({ who: g.who, text: g.text });
      }
    }
    if (type === 'event' && ctx && (ctx.eventId === 'elder' || ctx.eventId === 'fox')) {
      const pool = EVENT_TALK[ctx.eventId];
      const t = draw('talk_' + ctx.eventId, pool);
      if (t) lines.push({ who: ctx.eventId === 'elder' ? 'oldmage' : 'fox', text: t });
    }
    if (type === 'battle' || type === 'elite' || type === 'boss') {
      const s = draw('short', SHORT);
      if (s) lines.push({ who: s.who, text: s.text });
    }
    const dock = (type === 'shop' || type === 'event') ? 'screen' : null;
    Dialog.show(lines, { dock: dock });
  }
  /* Boss 房结束时由 rooms.js 调：记下这一局抽到的 Boss 与是否打赢，打赢就点亮对应残影档案 */
  function onBossEnd(act, info) {
    const kind = info && info.kind && BOSS[info.kind] ? info.kind : null;
    const killed = !info || info.killed !== false;
    lastBoss = { act: act || 1, kind: kind, killed: killed };
    if (killed) markLore(kind);
  }
  function onSettle(win) {
    if (!window.Dialog || !Dialog.isOn()) return;
    const lines = win ? winLines() : loseLines();
    if (lines && lines.length) Dialog.show(lines, { dock: 'overlay' });
  }

  window.SceneStory = {
    setHost: (h) => { host = h || null; },
    onRunStart: onRunStart,
    onCloseScreen: onCloseScreen,
    onMap: onMap,
    onEnterRoom: onEnterRoom,
    onBossEnd: onBossEnd,
    onSettle: onSettle,
    seasonOf: seasonOf,
    companion: () => companion,
    roadPicks: () => roadPicks.slice(),
    /* 旧城残影图鉴（营地入口用） */
    loreList: () => {
      const st = loadStore();
      return BOSS_ORDER.map(k => ({ kind: k, name: BOSS[k].name, archive: BOSS[k].archive, got: !!st.lore[k] }));
    },
    loreCount: () => {
      const st = loadStore();
      return BOSS_ORDER.filter(k => !!st.lore[k]).length;
    },
    flags: () => (loadStore().flags || {}),
    /* 给自检用：不落盘、不弹框，只算这一间房会出哪两句 */
    peek: function (season, act, step, type) {
      const A = (BASE[season] && BASE[season][act] && BASE[season][act][step]) || '';
      const B = ROOM_LINE[type] ? ROOM_LINE[type][0] : '';
      return A + B;
    },
    _data: { OPENING: OPENING, WEATHER_OPEN: WEATHER_OPEN, COMPANIONS: COMPANIONS, OPENING_SCENE: OPENING_SCENE, BASE: BASE, ROOM_LINE: ROOM_LINE, EVENT_LINE: EVENT_LINE, SHORT: SHORT, SHOP_TALK: SHOP_TALK, SHOP_GUEST: SHOP_GUEST, EVENT_TALK: EVENT_TALK, BOSS: BOSS, BOSS_ORDER: BOSS_ORDER, TRUTH_LINES: TRUTH_LINES, OLDMAGE_LINES: OLDMAGE_LINES, LOSE_LINES: LOSE_LINES, ROADSIDE: ROADSIDE },
    _beats: { afterAct1Lines: afterAct1Lines, afterAct2Lines: afterAct2Lines, winLines: winLines },
  };
})();
