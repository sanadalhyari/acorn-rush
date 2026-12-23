/* Acorn Rush in Arabic. How this file works is explained in ../i18n.js. Digits stay 0-9, as Jordanian apps and sites use them. */
(function () {
  'use strict';
  // Racing names are made of one word from each list plus a number: "Speedy Fox 42" is shown as "ثعلب سريع 42".
  // A few animals differ on purpose, because the exact word is feminine, rare or unlucky in Arabic (owl, otter, puffin)
  const ADJ = { Brave: 'شجاع', Happy: 'سعيد', Speedy: 'سريع', Sunny: 'مشرق', Fuzzy: 'منفوش', Lucky: 'محظوظ', Jolly: 'مرح', Clever: 'ذكي', Bouncy: 'نطّاط', Cosy: 'دافئ', Mighty: 'جبّار', Swift: 'خاطف', Snowy: 'ثلجي', Merry: 'بشوش', Zippy: 'نشيط', Plucky: 'جسور', Gentle: 'لطيف', Rosy: 'وردي', Daring: 'جريء', Sleepy: 'نعسان' };
  const ANI = { Otter: 'دلفين', Badger: 'غرير', Fox: 'ثعلب', Bunny: 'أرنوب', Hedgehog: 'قنفذ', Owl: 'صقر', Robin: 'حسّون', Beaver: 'قندس', Chipmunk: 'سنجوب', Panda: 'باندا', Puffin: 'بطريق', Raccoon: 'راكون', Mole: 'خلد', Wren: 'عصفور', Kitten: 'قطقوط', Pony: 'مهر', Duckling: 'بطبوط', Moose: 'أيّل', Lynx: 'وشق', Squirrel: 'سنجاب' };

  I18N.add({
    code: 'ar', name: 'العربية', dir: 'rtl',
    extra(s) {
      if (ADJ[s] || ANI[s]) return ADJ[s] || ANI[s];
      const tricks = /^((?:Flip|Spin)(?: \+ (?:Flip|Spin))*)! \+(\d+) 🌰$/.exec(s); // on the wheel "Spin" is another word
      if (tricks) return tricks[1].replace(/Flip/g, 'شقلبة').replace(/Spin/g, 'دورة') + '! +' + tricks[2] + ' 🌰';
      const m = /^([A-Z][a-z]+) ([A-Z][a-z]+) (\d+)$/.exec(s);
      return m && ADJ[m[1]] && ANI[m[2]] ? ANI[m[2]] + ' ' + ADJ[m[1]] + ' ' + m[3] : null;
    },
    forms: {
      acorn: { one: 'بلوطة واحدة', two: 'بلوطتين', few: '# بلوطات', many: '# بلوطة', other: '# بلوطة' },
      acornP: { few: '# بلوطات', other: '# بلوطة' }, // after a plus sign: always with the number
      level: { one: 'مستوى واحدًا', two: 'مستويين', few: '# مستويات', other: '# مستوى' },
      minute: { one: 'دقيقة', two: 'دقيقتين', few: '# دقائق', other: '# دقيقة' },
      spin: { one: 'لفّة مجانية واحدة', two: 'لفّتان مجانيتان', few: '# لفّات مجانية', other: '# لفّة مجانية' },
      day: { one: 'يوم واحد', two: 'يومين', few: '# أيام', other: '# يومًا' },
      pad: { one: 'لوحة تسريع واحدة', two: 'لوحتي تسريع', few: '# لوحات تسريع', other: '# لوحة تسريع' },
      jump: { one: 'قفزة كبيرة', two: 'قفزتين كبيرتين', few: '# قفزات كبيرة', other: '# قفزة كبيرة' },
      ramp: { one: 'منصّة قفز واحدة', two: 'منصّتي قفز', few: '# منصّات قفز', other: '# منصّة قفز' },
      trick: { one: 'حركة واحدة', two: 'حركتين', few: '# حركات', other: '# حركة' },
      power: { one: 'قوة خارقة واحدة', two: 'قوتين خارقتين', few: '# قوى خارقة', other: '# قوة خارقة' },
      star: { one: 'نجمة واحدة', two: 'نجمتان', few: '# نجوم', other: '# نجمة' },
      chance: { one: 'فرصة ثانية واحدة', two: 'فرصتان ثانيتان', few: '# فرص ثانية', other: '# فرصة ثانية' },
    },
    text: {
      // ---- main menu, loading ----
      'Loading the slope…': 'نجهّز المنحدر…',
      'Could not load the 3D engine. Please restart the app.': 'تعذّر تحميل محرّك الألعاب. أعد تشغيل التطبيق من فضلك.',
      "Nutmeg's sled adventure": 'مغامرة جوزة على الزلاجة',
      'Slide!': 'انطلق!', 'Play': 'العب', 'Play level {n}': 'العب المستوى {n}',
      'Shop': 'المتجر', 'Levels': 'المستويات', 'Daily': 'اليومي', 'Spin': 'العجلة', 'Settings': 'الإعدادات', 'How to play': 'كيف تلعب', 'Energy': 'الطاقة',
      'Pause': 'إيقاف مؤقت', 'Close': 'إغلاق', 'Level {n}': 'المستوى {n}', 'Race': 'سباق',
      'Maple Valley': 'وادي القيقب', 'Drizzle Town': 'بلدة الرذاذ', 'Frosty Pines': 'غابة الصقيع', 'Sunstone Canyon': 'وادي حجر الشمس', 'Blossom Garden': 'حديقة الأزهار',
      // ---- during a run ----
      'COMBO': 'كومبو', 'km/h': 'كم/س', 'BOOST': 'تسريع', 'AIR': 'طيران',
      'Pull back and let go!': 'اسحب للخلف ثم اترك!', 'Pull back further!': 'اسحب أكثر!', 'Max power! Let go!': 'أقصى قوة! اترك!', 'Max power!': 'أقصى قوة!', 'Let go to launch!': 'اترك لتنطلق!',
      'Swipe to steer': 'اسحب إصبعك للتوجيه', 'Lift your finger to hop': 'ارفع إصبعك لتقفز',
      'Rocket': 'صاروخ', 'Shield': 'درع', 'Magnet': 'مغناطيس', 'Double acorns': 'بلوط مضاعف', 'Super jump': 'قفزة خارقة', 'Rocket used up': 'انتهى الصاروخ',
      'Flip': 'شقلبة', 'Spin!': 'لِفّ!', 'Sloppy landing!': 'هبوط غير متقن!', '{x}! +{n} 🌰': '{x}! +{n} 🌰',
      'Big air!': 'طيران عالٍ!', 'Perfect landing!': 'هبوط مثالي!', 'Close call! +{n} 🌰': 'نجوت بأعجوبة! +{n} 🌰',
      'Acorn chain ×{n}! +{n2} 🌰': 'سلسلة بلوط ×{n}! +{n2} 🌰', 'Lucky acorn ×3': 'بلوطة الحظ ×3',
      'Smash!': 'تحطيم!', 'Shield popped!': 'انفجر الدرع!', 'Bonk! Keep going': 'طاخ! واصل التزلج',
      '🛡️ A free shield to help you through!': '🛡️ درع مجاني ليساعدك على العبور!', 'ACORN CEILING ↑': 'سقف البلوط ↑',
      'Best {n} s': 'الأفضل {n} ث', '{n} s': '{n} ث', '{n} m': '{n} م', '{n}h {n2}m': '{n} س {n2} د',
      // ---- end screen ----
      'Bonk!': 'طاخ!', 'Level {n} complete!': 'أنهيت المستوى {n}!', 'Try again': 'حاول مجددًا', 'Next level': 'المستوى التالي', 'Free retry!': 'محاولة مجانية!',
      '{n} acorns this run, banked to your shop.': 'جمعت {n:acorn} في هذه الجولة، وأضفناها إلى رصيدك.', 'Top speed {n} km/h.': 'أقصى سرعة {n} كم/س.',
      'Next up: level {n} in {x}.': 'التالي: المستوى {n} في {x}.', 'You have {n} acorns to spend.': 'رصيدك {n:acornP}.', 'Doubled!': 'تضاعفت!',
      'Time {n} s.': 'الزمن {n} ث.', 'Time {n} s (best {n2} s).': 'الزمن {n} ث (الأفضل {n2} ث).', 'New best, {n} s faster!': 'رقم جديد، أسرع بـ {n} ث!',
      'Your ghost is updated.': 'تم تحديث شبحك.', 'Your ghost will race you next time': 'سيسابقك شبحك في المرة القادمة',
      'For 3 stars: {a} and {b}.': 'للحصول على 3 نجوم: {a} و{b}.', 'For 3 stars: {a}.': 'للحصول على 3 نجوم: {a}.', 'finish without a bonk': 'أنهِ المستوى دون اصطدام', 'collect {n} acorns': 'اجمع {n:acorn}', 'Perfect level!': 'مستوى مثالي!',
      'So close! Only {n} m from the finish!': 'كنت قريبًا جدًا! بقي {n} م فقط على خط النهاية!', 'Only {n} m from the finish!': 'بقي {n} م فقط على خط النهاية!',
      'You were {n} s ahead of your best!': 'كنت متقدمًا على أفضل زمن لك بـ {n} ث!', 'Only {n} s off your best!': 'ينقصك {n} ث فقط عن أفضل زمن لك!',
      'New furthest on this level: {n}%!': 'أبعد مسافة لك في هذا المستوى: {n}%!', '{n}% short of your best ({n2}%).': 'ينقصك {n}% عن أفضل نتيجة لك ({n2}%).',
      'You can buy the {x} now!': 'يمكنك شراء «{x}» الآن!', '{n} acorns until the {x}.': 'بقي {n:acornP} للحصول على «{x}».',
      'Watch a video: double your acorns': 'شاهد فيديو: ضاعف بلوطاتك', 'Watch a video: +{n} more acorns': 'شاهد فيديو: +{n:acornP}', 'Watch a video: keep sliding': 'شاهد فيديو: واصل التزلج',
      '{x} (loading…)': '{x} (جارٍ التحميل…)', '+{n} bonus acorns!': '+{n:acornP} مكافأة!', 'Revive': 'عودة', 'Revive ({n} left)': 'عُد للجولة (بقي {n})',
      '🛒 The acorn shop is open!': '🛒 افتُتح متجر البلوط!', '🎯 Daily missions and the lucky spin are unlocked!': '🎯 المهام اليومية وعجلة الحظ متاحة الآن!',
      // ---- levels map ----
      '{n} of {n2} stars. Tap a level to play it.': '{n} من {n2} نجمة. اضغط على مستوى لتلعبه.', 'Chapter {n}': 'الفصل {n}', 'Level {n}, {n2} stars': 'المستوى {n}، {n2:star}', 'Level {n}, locked': 'المستوى {n}، مقفل',
      // ---- pause ----
      'Paused': 'توقف مؤقت', 'Nutmeg is waiting on the slope.': 'جوزة تنتظرك على المنحدر.', 'Keep sliding': 'واصل التزلج', 'Leave race': 'مغادرة السباق', 'Race menu': 'قائمة السباق',
      'The race keeps going for everyone else while this is open.': 'السباق مستمر للآخرين ما دامت هذه القائمة مفتوحة.', 'Keep racing': 'واصل السباق',
      // ---- how to play ----
      'Skip': 'تخطَّ', 'Back': 'رجوع', 'Next': 'التالي', "Let's slide!": 'هيا ننطلق!', 'Got it': 'فهمت',
      'Launch with the slingshot': 'انطلق بالمقلاع', 'Put your finger on the screen, pull down to stretch the rope, then let go. The further you pull, the faster you launch.': 'ضع إصبعك على الشاشة واسحب للأسفل لتشدّ الحبل ثم اتركه. كلما سحبت أكثر انطلقت أسرع.',
      'Slide your finger left or right anywhere on the screen. Prefer tilting the phone? Switch it in ⚙ Settings.': 'حرّك إصبعك يمينًا أو يسارًا في أي مكان على الشاشة. تفضّل إمالة الهاتف؟ غيّرها من ⚙ الإعدادات.',
      'Let go of the screen and Nutmeg hops. Let go again in the air for one more lift to reach higher acorns.': 'ارفع إصبعك عن الشاشة فتقفز جوزة. ارفعه مرة أخرى في الهواء لتعلو أكثر وتصل إلى البلوط المرتفع.',
      'Tricks and combos': 'الحركات والكومبو', 'In the air, flick up to flip or flick sideways to spin, and land it for bonus acorns. Tricks, close calls and big air build your combo, which multiplies your bonuses up to x5.': 'في الهواء، اسحب بسرعة للأعلى لتتشقلب أو إلى الجانب لتدور، واهبط بسلام لتربح بلوطًا إضافيًا. الحركات والنجاة بأعجوبة والطيران العالي ترفع الكومبو الذي يضاعف مكافآتك حتى 5 مرات.',
      'Grab acorns, ride the pads': 'اجمع البلوط واركب لوحات التسريع', 'Yellow pads shoot you down a trail of acorns, ramps fly you over rivers, and power-up rings give you a 🚀 rocket, 🛡️ shield, 🧲 magnet, ✖2 acorns or 🦘 super jump. Once a level, a golden ramp reaches the acorn ceiling, where golden acorns count double.': 'اللوحات الصفراء تدفعك على طريق من البلوط، ومنصّات القفز تطير بك فوق الأنهار، وحلقات القوى تمنحك 🚀 صاروخًا أو 🛡️ درعًا أو 🧲 مغناطيسًا أو ✖2 بلوطًا مضاعفًا أو 🦘 قفزة خارقة. ومرة في كل مستوى، تصل بك منصّة ذهبية إلى سقف البلوط حيث تُحسب البلوطة الذهبية باثنتين.',
      "Don't bonk!": 'احذر الاصطدام!', 'Dodge pumpkins, crates and other obstacles. Reach the 🏁 finish to unlock the next world, then spend your acorns in the shop.': 'تفادَ اليقطين والصناديق وغيرها من العوائق. صِل إلى خط النهاية 🏁 لتفتح العالم التالي، ثم أنفق بلوطاتك في المتجر.',
      // ---- energy ----
      'You need {n} energy to play.': 'تحتاج إلى {n} طاقة لتلعب.', 'Next energy in {t}.': 'الطاقة التالية بعد {t}.', 'Your energy is full.': 'طاقتك ممتلئة.', 'Full in {t}.': 'تمتلئ بعد {t}.',
      'Watch a video: +{n} energy': 'شاهد فيديو: +{n} طاقة', 'Watch a video: +{n} energy (loading…)': 'شاهد فيديو: +{n} طاقة (جارٍ التحميل…)', 'Buy energy': 'شراء طاقة',
      'Each run costs {n} energy.': 'كل جولة تكلّف {n} طاقة.', 'You get 1 back every {n} minutes, up to {n2}.': 'تستعيد 1 كل {n:minute}، حتى {n2}.', 'Videos for energy are in the app.': 'فيديوهات الطاقة متاحة في التطبيق.',
      'Buy +{n} energy for 🌰 {n2}': 'اشترِ +{n} طاقة مقابل 🌰 {n2}', '{n} of {n2} left today': 'بقي {n} من {n2} اليوم', 'you have {n} acorns': 'رصيدك {n:acornP}', 'All {n} used today. More tomorrow!': 'استخدمت الـ {n} كلها اليوم. المزيد غدًا!',
      '+{n} energy': '+{n} طاقة', 'Refill energy (test only)': 'املأ الطاقة (للتجربة فقط)', 'Shown only in TestFlight copies': 'يظهر في نسخ TestFlight فقط', 'Energy refilled ⚡ (test)': 'امتلأت الطاقة ⚡ (تجربة)', "Remind me when it's full": 'ذكّرني عندما تمتلئ',
      // ---- shop ----
      'Acorn shop': 'متجر البلوط', 'Done': 'تم', 'Premium': 'مميّز', 'Sleds': 'الزلاجات', 'Hats': 'القبعات', 'Scarves': 'الأوشحة', 'Trails': 'الآثار', 'Power-ups': 'القوى الخارقة', 'Upgrades': 'الترقيات',
      '{x} {n}/{n2}': '{x} {n}/{n2}', 'Common': 'عادي', 'Rare': 'نادر', 'Epic': 'ملحمي', 'Legendary': 'أسطوري',
      'You have {n}': 'لديك {n}', 'Buy': 'شراء', 'Maxed': 'الحد الأقصى', 'Wearing': 'ترتديه', 'Riding': 'تركبها', 'On': 'مفعّل', 'Off': 'متوقف', 'Equip': 'استخدم', 'Equipped!': 'تم التجهيز!',
      '{x} unlocked!': 'حصلت على «{x}»!', '{x} level {n}': '{x}: المستوى {n}', '+{n} {x}': '+{n} {x}', '{x} ×{n}': '{x} ×{n}', 'Trying on: {x}': 'تجربة: {x}',
      'Oak sled': 'زلاجة البلوط', 'Trusty, sturdy, a little scuffed.': 'موثوقة ومتينة، مع بعض الخدوش.', 'Maple racer': 'متسابقة القيقب', 'Leaf red with golden rails.': 'حمراء كورق الخريف بقضبان ذهبية.',
      'Mint breeze': 'نسمة النعناع', 'Cool green with white rails.': 'خضراء منعشة بقضبان بيضاء.', 'Berry bob': 'زلاجة التوت', 'Purple deck, pink rails.': 'سطح بنفسجي وقضبان وردية.',
      'Snowflake': 'ندفة الثلج', 'Icy white and sky blue.': 'أبيض جليدي وأزرق سماوي.', 'Midnight glow': 'وهج منتصف الليل', 'Dark deck with glowing rails.': 'سطح داكن بقضبان متوهجة.',
      'Golden sled': 'الزلاجة الذهبية', 'Pure treasure. Earns +{n}% acorns.': 'كنز حقيقي. تمنحك +{n}% من البلوط.', 'Jungle runner': 'عدّاءة الأدغال', 'Mossy green deck, vine-brown rails.': 'سطح أخضر طحلبي وقضبان بنية.',
      'Rocket sled': 'الزلاجة الصاروخية', 'Red and white with glowing rails.': 'حمراء وبيضاء بقضبان متوهجة.', 'Royal carriage': 'العربة الملكية', 'Purple and gold.': 'بنفسجي وذهبي.', 'Earns +{n}% acorns.': 'تمنحك +{n}% من البلوط.',
      'Shadow sled': 'زلاجة الظل', 'Black with violet glow.': 'سوداء بوهج بنفسجي.', 'Candy cane': 'عصا الحلوى', 'Peppermint red and white.': 'أحمر وأبيض بلون حلوى النعناع.', 'Starlight': 'ضوء النجوم', 'A night-sky deck with shining gold rails.': 'سطح بلون سماء الليل وقضبان ذهبية لامعة.',
      'No hat': 'بلا قبعة', 'Just those fluffy ears.': 'الأذنان المنفوشتان فقط.', 'Knit beanie': 'قبعة صوف', 'Red and cosy with a pom-pom.': 'حمراء ودافئة مع كرة صوف.', 'Sporty cap': 'قبعة رياضية', 'Blue cap for speedy days.': 'قبعة زرقاء لأيام السرعة.',
      'Party hat': 'قبعة الحفلات', 'Every run is a celebration.': 'كل جولة احتفال.', 'Big bow': 'فيونكة كبيرة', 'A bright pink ribbon.': 'شريط وردي زاهٍ.', 'Aviator goggles': 'نظارات الطيّار', 'For those big ramp jumps.': 'للقفزات الكبيرة من المنصّات.',
      'Flower crown': 'تاج الزهور', 'Picked fresh in Blossom Garden.': 'قُطفت للتو من حديقة الأزهار.', 'Explorer hat': 'قبعة المستكشف', 'Ready for Sunstone Canyon.': 'جاهزة لوادي حجر الشمس.', 'Top hat': 'قبعة رسمية', 'Dapper, with a red band.': 'أنيقة بشريط أحمر.',
      'Pirate hat': 'قبعة القرصان', 'Arr, the acorns are mine.': 'هاها، كل البلوط لي!', 'Viking helmet': 'خوذة الفايكنغ', 'Horns for the brave.': 'قرون للشجعان.', 'Royal crown': 'التاج الملكي', 'Queen of the slopes.': 'ملكة المنحدرات.',
      'Diamond crown': 'تاج الألماس', 'Silver set with sparkling gems.': 'فضي مرصّع بجواهر براقة.', 'Ninja headband': 'عصبة النينجا', 'Swift and silent.': 'سرعة وصمت.', 'Santa hat': 'قبعة سانتا', 'Ho ho ho.': 'هو هو هو!',
      // ---- legendary sets ----
      'Phoenix set': 'مجموعة العنقاء', 'Frost dragon set': 'مجموعة تنين الجليد', 'Buy it with acorns': 'اشترها بالبلوط', '{n} of {n2} pieces collected.': 'جمعت {n} من {n2} قطع.', 'Try it on': 'جرّبها', 'Tap again to buy': 'اضغط مجددًا للشراء',
      'Phoenix sled': 'زلاجة العنقاء', 'Wings of flame and a golden beak.': 'أجنحة من لهب ومنقار ذهبي.', 'Phoenix crest': 'تاج ريش العنقاء', 'A fan of flame feathers.': 'مروحة من ريش اللهب.', 'Phoenix collar': 'طوق العنقاء', 'Warm feathers in red and gold.': 'ريش دافئ بالأحمر والذهبي.', 'Phoenix embers': 'جمر العنقاء', 'Glowing embers rise behind you.': 'جمر متوهج يتصاعد خلفك.',
      'Frost dragon sled': 'زلاجة تنين الجليد', 'Ice wings and a crystal tail.': 'أجنحة جليدية وذيل من الكريستال.', 'Dragon horns': 'قرون التنين', 'Curved ice horns and a crystal.': 'قرون جليدية منحنية وكريستالة.', 'Dragon scales': 'حراشف التنين', 'A collar of icy scales.': 'طوق من الحراشف الجليدية.', 'Northern lights': 'أضواء الشمال', 'Green, blue and violet lights rise behind you.': 'أضواء خضراء وزرقاء وبنفسجية تتصاعد خلفك.',
      'Jumps higher, goes faster and earns +{n}% acorns.': 'تقفز أعلى وتنطلق أسرع وتمنحك +{n}% من البلوط.', 'Frost dragon sled (+{n}% acorns), Dragon horns, Dragon scales, Northern lights trail': 'زلاجة تنين الجليد (+{n}% بلوط)، قرون التنين، حراشف التنين، أثر أضواء الشمال',
      'Both legendary sleds have the same powers.': 'للزلاجتين الأسطوريتين القوى نفسها.', 'Sled powers are switched off in online races.': 'قوى الزلاجات متوقفة في السباقات عبر الإنترنت.',
      'Club headphones': 'سماعات النادي', 'Nutmeg Club members only.': 'لأعضاء نادي جوزة فقط.', 'Wizard hat': 'قبعة الساحر', 'Sprinkled with tiny gold stars.': 'مرشوشة بنجوم ذهبية صغيرة.',
      'Forest green': 'أخضر الغابة', 'Cherry red': 'أحمر كرزي', 'Ocean blue': 'أزرق المحيط', 'Sunny yellow': 'أصفر مشمس', 'Bubblegum': 'وردي العلكة', 'Plum': 'برقوقي', 'Snow white': 'أبيض الثلج', 'Pumpkin orange': 'برتقالي اليقطين', 'Lagoon teal': 'فيروزي البحيرة', 'Midnight black': 'أسود الليل',
      'Galaxy': 'المجرّة', 'Deep space blue.': 'أزرق الفضاء العميق.', 'Royal cape': 'الوشاح الملكي', 'Velvet purple.': 'بنفسجي مخملي.', 'Ninja night': 'ليل النينجا', 'Dark as a shadow.': 'داكن كالظل.', 'Peppermint': 'حلوى النعناع', 'Candy red.': 'أحمر الحلوى.', 'No scarf': 'بلا وشاح',
      'Classic groove': 'الأثر الكلاسيكي', 'Simple sled marks.': 'آثار زلاجة بسيطة.', 'Gold sparkle': 'بريق ذهبي', 'A glittering golden line.': 'خط ذهبي لامع.', 'Frost': 'الصقيع', 'Icy blue shimmer.': 'لمعان أزرق جليدي.', 'Leafy': 'أوراق الشجر', 'Green leaves swirl behind you.': 'أوراق خضراء تدور خلفك.',
      'Pink and mint.': 'وردي ونعناعي.', 'Rainbow': 'قوس قزح', 'Every colour at once.': 'كل الألوان معًا.', 'Fire': 'النار', 'Leave flames behind.': 'اترك اللهب خلفك.', 'Hearts': 'القلوب', 'Pink love trail.': 'أثر وردي من القلوب.', 'Violet and gold.': 'بنفسجي وذهبي.',
      'Gold dust': 'غبار الذهب', 'Pure royal gold.': 'ذهب ملكي خالص.', 'Smoke': 'الدخان', 'A ninja vanishes.': 'اختفى النينجا.', 'A winter flurry.': 'زخّة ثلج شتوية.',
      'Bubble shield': 'درع الفقاعة', 'Bounce off one bump in a run.': 'يحميك من اصطدام واحد في الجولة.', 'Head start': 'انطلاقة صاروخية', 'Rocket off the line and smash through anything for 3 s.': 'انطلق كالصاروخ وحطّم كل ما أمامك لمدة 3 ثوانٍ.',
      'Mega magnet': 'مغناطيس عملاق', 'Pulls in acorns from far away for one run.': 'يجذب البلوط من بعيد لجولة واحدة.', 'Second chance': 'فرصة ثانية', 'Keep sliding after a crash.': 'واصل التزلج بعد الاصطدام.',
      'Acorn magnet': 'مغناطيس البلوط', 'Pull in acorns from a little farther each level.': 'يجذب البلوط من مسافة أبعد مع كل مستوى.', 'Super pads': 'لوحات خارقة', 'Boost pads push harder and last longer.': 'لوحات التسريع تدفعك أقوى ولمدة أطول.', 'Lucky acorns': 'بلوط الحظ', 'More acorns count triple.': 'مزيد من البلوط يُحسب بثلاثة أضعاف.',
      'Grippy paws': 'مخالب ثابتة', 'Sharper, quicker steering.': 'توجيه أدق وأسرع.', 'Bouncy sled': 'زلاجة نطّاطة', 'Launch higher off ramps and bumps to reach sky acorns.': 'اقفز أعلى من المنصّات والمطبات لتصل إلى بلوط السماء.',
      // ---- premium shop ----
      'Best deals': 'أفضل العروض', 'Cosmetic packs': 'حزم المظهر', 'Acorns': 'البلوط', 'Membership': 'العضوية', 'Free acorns': 'بلوط مجاني',
      'Watch a short video for {n} acorns.': 'شاهد فيديو قصيرًا واحصل على {n:acorn}.', '{n} left today.': 'بقي {n} اليوم.', 'Come back tomorrow for more.': 'عُد غدًا للمزيد.', 'Done today': 'انتهى لليوم', 'Watch': 'شاهد',
      'Buy these in the app': 'الشراء من داخل التطبيق', 'Get Acorn Rush on iOS or Android to buy them. You can preview any pack here: tap it to try it on Nutmeg.': 'نزّل Acorn Rush على iOS أو Android للشراء. يمكنك معاينة أي حزمة هنا: اضغط عليها لتجربها على جوزة.',
      'Active': 'مفعّلة', 'Owned': 'لديك', 'In the app': 'في التطبيق', 'Not available yet': 'غير متوفر بعد', 'Loading…': 'جارٍ التحميل…', 'Restore purchases': 'استعادة المشتريات', 'Privacy settings': 'إعدادات الخصوصية',
      'Purchases restored': 'تمت استعادة المشتريات', 'Could not restore': 'تعذّرت الاستعادة', 'Unknown item': 'عنصر غير معروف', 'Purchases are available in the mobile app': 'الشراء متاح في تطبيق الهاتف', 'This item is not available right now': 'هذا العنصر غير متوفر الآن', 'Purchase failed': 'فشلت عملية الشراء', 'Not available here': 'غير متاح هنا',
      'Mega bundle': 'الحزمة الكبرى', 'All 4 cosmetic packs, the Trail pack, Golden acorn and Remove ads': 'حزم المظهر الأربع وحزمة الآثار والبلوطة الذهبية وإزالة الإعلانات', 'Save {n}%': 'وفّر {n}%',
      'Starter pack': 'حزمة البداية', 'No more ads between runs, 2,000 acorns and 3 of every power-up': 'بلا إعلانات بين الجولات، مع 2,000 بلوطة و3 من كل قوة خارقة', 'One time': 'مرة واحدة',
      'Golden acorn': 'البلوطة الذهبية', 'Every acorn you collect counts double, forever': 'كل بلوطة تجمعها تُحسب باثنتين، للأبد', 'Remove ads': 'إزالة الإعلانات', 'No more ads between runs.': 'بلا إعلانات بين الجولات.', 'Bonus video ads stay optional.': 'فيديوهات المكافآت تبقى اختيارية.',
      'Lucky spin plus': 'عجلة الحظ بلس', 'A second free spin every day, and every spin prize is doubled': 'لفّة مجانية ثانية كل يوم، وكل جوائز العجلة مضاعفة',
      'Royal pack': 'الحزمة الملكية', 'Royal carriage sled (+{n}% acorns), Diamond crown, Royal cape, Gold-dust trail': 'العربة الملكية (+{n}% بلوط)، تاج الألماس، الوشاح الملكي، أثر غبار الذهب',
      'Starlight pack': 'حزمة ضوء النجوم', 'Starlight sled (+{n}% acorns), Wizard hat, Galaxy scarf, Starlight trail': 'زلاجة ضوء النجوم (+{n}% بلوط)، قبعة الساحر، وشاح المجرّة، أثر ضوء النجوم',
      'Ninja pack': 'حزمة النينجا', 'Shadow sled (+{n}% acorns), Ninja headband, Midnight scarf, Smoke trail': 'زلاجة الظل (+{n}% بلوط)، عصبة النينجا، وشاح الليل، أثر الدخان',
      'Holiday pack': 'حزمة الأعياد', 'Candy-cane sled (+{n}% acorns), Santa hat, Peppermint scarf, Snowflake trail': 'زلاجة عصا الحلوى (+{n}% بلوط)، قبعة سانتا، وشاح حلوى النعناع، أثر ندف الثلج', 'Seasonal': 'موسمية',
      'Trail pack': 'حزمة الآثار', 'Rainbow, Fire and Hearts trails behind your sled': 'آثار قوس قزح والنار والقلوب خلف زلاجتك',
      'Pouch of acorns': 'كيس بلوط', '{n} acorns': '{n:acorn}', 'acorns': 'بلوطة', 'Basket of acorns': 'سلة بلوط', '3,500 acorns (best for a new sled)': '3,500 بلوطة (الأنسب لزلاجة جديدة)', 'Popular': 'الأكثر طلبًا',
      'Treasure chest': 'صندوق الكنز', 'Best value': 'أفضل قيمة', 'Acorn vault': 'خزنة البلوط', '30,000 acorns: enough for every upgrade': '30,000 بلوطة: تكفي لكل الترقيات', '+{n}% free': '+{n}% مجانًا',
      'Power-up box': 'صندوق القوى', '5 shields, 5 head starts, 5 mega magnets and 5 second chances': '5 دروع و5 انطلاقات صاروخية و5 مغناطيسات عملاقة و5 فرص ثانية', 'Second-chance pack': 'حزمة الفرصة الثانية', '5 second chances to keep sliding after a bonk': '5 فرص ثانية لتواصل التزلج بعد الاصطدام',
      'Nutmeg Club': 'نادي جوزة', '300 acorns every day, double mission rewards, no ads between runs and the Club headphones': '300 بلوطة كل يوم، ومكافآت مهام مضاعفة، وبلا إعلانات بين الجولات، مع سماعات النادي', 'Monthly': 'شهري', '{p}/month': '{p} شهريًا',
      'Welcome to the Nutmeg Club!': 'أهلًا بك في نادي جوزة!', '+{n} acorns': '+{n:acornP}', '+{n} acorns. Thank you!': '+{n:acornP}. شكرًا لك!', '+5 of every power-up. Thank you!': '+5 من كل قوة خارقة. شكرًا لك!', '+5 second chances. Thank you!': '+5 فرص ثانية. شكرًا لك!', '{x} unlocked. Thank you!': 'حصلت على «{x}». شكرًا لك!',
      'No internet, so no video right now. Try again when you are online.': 'لا يوجد إنترنت، فلا فيديو الآن. حاول عندما تتصل بالشبكة.', 'No video is ready right now. Please try again in a minute.': 'لا يوجد فيديو جاهز الآن. حاول بعد دقيقة من فضلك.',
      // ---- daily rewards and missions ----
      'Daily rewards and missions': 'المكافآت والمهام اليومية', 'Login streak': 'أيام الدخول المتتالية', "Today's missions": 'مهام اليوم', 'Day {n}': 'اليوم {n}', 'Day {n} reward': 'مكافأة اليوم {n}', '{n}-day streak': '{n:day} على التوالي', 'Claim': 'استلم',
      'shield': 'درع', 'head start': 'انطلاقة صاروخية', 'mega magnet': 'مغناطيس عملاق', 'second chance': 'فرصة ثانية', 'boost': 'انطلاقة', 'magnet': 'مغناطيس', 'revive': 'عودة', 'gift': 'هدية', '+ {x}': '+ {x}',
      'Watch a video: claim it twice': 'شاهد فيديو: استلمها مرتين', "Today's reward claimed.": 'استلمت مكافأة اليوم.', 'Come back tomorrow for day {n}: {x}.': 'عُد غدًا لمكافأة اليوم {n}: {x}.', 'Day {n}: {x}': 'اليوم {n}: {x}',
      'Nutmeg Club bonus': 'مكافأة نادي جوزة', '300 acorns, every day': '300 بلوطة كل يوم', '+300 Club acorns': '+300 بلوطة من النادي', '{x} (Club ×2)': '{x} (النادي ×2)',
      'Collect {n} acorns': 'اجمع {n:acorn}', 'Hit {n} boost pads': 'مُرّ على {n:pad}', 'Make {n} big jumps': 'اقفز {n:jump}', 'Grab {n} acorns in mid-air': 'التقط {n:acorn} في الهواء', 'Clear {n} levels': 'أنهِ {n:level}', 'Slide {n} m': 'تزلّج {n} م', 'Launch off {n} ramps': 'انطلق من {n:ramp}',
      'Clear a level without a bonk': 'أنهِ مستوى دون اصطدام', 'Buy something in the shop': 'اشترِ شيئًا من المتجر', 'Land {n} tricks': 'نفّذ {n:trick} بنجاح', 'Grab {n} power-ups': 'التقط {n:power}',
      'Finish all 3': 'أنهِ المهام الثلاث', 'Bonus: 150 acorns + a mystery power-up': 'مكافأة: 150 بلوطة + قوة خارقة مفاجئة', 'Mission complete!': 'اكتملت المهمة!', 'Claim it in Daily missions': 'استلم مكافأتها من المهام اليومية',
      // ---- lucky spin ----
      'Lucky spin': 'عجلة الحظ', 'Boost': 'انطلاقة', '{n} free spin today': '{n:spin} اليوم', '{n} free spins today': '{n:spin} اليوم', 'prizes doubled': 'الجوائز مضاعفة', 'Free spin used.': 'استخدمت اللفّة المجانية.', 'Come back tomorrow!': 'عُد غدًا!',
      'Watch a video: spin again ({n} left)': 'شاهد فيديو: لِفّ مجددًا (بقي {n})', 'Lucky spin plus in the ⭐ Premium shop: 2 free spins a day, double prizes.': 'عجلة الحظ بلس في المتجر ⭐ المميّز: لفّتان مجانيتان يوميًا وجوائز مضاعفة.',
      'Remind me tomorrow': 'ذكّرني غدًا', 'Spinning…': 'العجلة تدور…', 'You won {n} acorns!': 'ربحت {n:acorn}!', 'You won {n}× {x}!': 'ربحت {n}× {x}!', 'You won {x}!': 'ربحت {x}!',
      // ---- settings ----
      'Same as phone': 'لغة الهاتف', 'Graphics & battery': 'الرسوم والبطارية', 'Graphics': 'الرسوم', 'Auto': 'تلقائي', 'High': 'عالٍ', 'Battery saver': 'توفير البطارية', 'Battery saver keeps your phone cooler and lasts longer.': 'توفير البطارية يبقي هاتفك أبرد ويطيل عمر الشحن.', 'Auto picks for you.': 'الوضع التلقائي يختار لك الأنسب.',
      'Sound': 'الصوت', 'Sound effects': 'المؤثرات الصوتية', 'Music': 'الموسيقى', 'Vibration': 'الاهتزاز', 'Controls': 'التحكم', 'Steering': 'التوجيه', 'Swipe': 'السحب', 'Tilt phone': 'إمالة الهاتف', 'Steering sensitivity': 'حساسية التوجيه', 'Low': 'منخفض', 'Medium': 'متوسط',
      'Layout': 'وضعية اليد', 'Right-handed': 'اليد اليمنى', 'Left-handed': 'اليد اليسرى', 'Comfort': 'الراحة', 'Camera shake': 'اهتزاز الكاميرا', 'Full': 'كامل', 'Text size': 'حجم النص', 'Normal': 'عادي', 'Large': 'كبير', 'Colours': 'الألوان', 'Standard': 'قياسي', 'Colour-blind friendly': 'مناسب لعمى الألوان',
      'Ghost of your best run': 'شبح أفضل جولة لك', 'Show': 'إظهار', 'Hide': 'إخفاء', 'Reminders': 'التذكيرات', 'Full energy and your daily free spin.': 'عند امتلاء الطاقة وتوفّر لفّتك المجانية.', 'One a day at most, never at night.': 'مرة في اليوم كحد أقصى، ولا تذكير ليلًا.',
      'Hold your phone the way you like at the start of a run: that becomes straight ahead.': 'أمسك هاتفك بالوضعية التي تريحك عند بداية الجولة: ستكون هي اتجاه الأمام.', 'Tilt needs motion access. Using swipe.': 'تحتاج الإمالة إلى إذن الحركة. سنستخدم السحب.',
      'Reminders on 🔔 You can turn them off in Settings.': 'التذكيرات مفعّلة 🔔 يمكنك إيقافها من الإعدادات.', "Allow notifications for Acorn Rush in your phone's settings first.": 'اسمح أولًا بإشعارات Acorn Rush من إعدادات هاتفك.',
      // ---- phone reminders ----
      'Your energy is full!': 'طاقتك امتلأت!', 'Nutmeg is rested and ready to slide.': 'جوزة ارتاحت وجاهزة للتزلج.', 'Your free spin is ready!': 'لفّتك المجانية جاهزة!', 'Give the lucky wheel a whirl.': 'جرّب حظك مع العجلة.', 'Your energy is full too.': 'وطاقتك امتلأت أيضًا.', 'Time to slide!': 'حان وقت التزلج!',
      // ---- online races ----
      'Online race': 'سباق أونلاين', 'Leaderboards': 'المتصدّرون', 'Online play needs an internet connection.': 'اللعب أونلاين يحتاج إلى اتصال بالإنترنت.', 'You can still race 3 CPU squirrels.': 'لا يزال بإمكانك مسابقة 3 سناجب من الكمبيوتر.', 'Race CPU squirrels': 'سابق الكمبيوتر',
      'New name': 'اسم جديد', 'Quick race': 'سباق سريع', 'Create room': 'إنشاء غرفة', 'Join with code': 'انضم برمز', 'Race up to 3 other squirrels down the same slope.': 'سابق حتى 3 سناجب أخرى على المنحدر نفسه.', 'You keep every acorn you collect.': 'كل بلوطة تجمعها هي لك.', 'Your racing name': 'اسمك في السباق',
      'Voice chat is only in private rooms, with friends who have your code.': 'المحادثة الصوتية في الغرف الخاصة فقط، مع أصدقاء لديهم الرمز.', 'Your mic stays off until you tap it.': 'الميكروفون مغلق حتى تضغط عليه.',
      'Join': 'انضم', 'Join a room': 'الانضمام إلى غرفة', 'Type the 4-letter code your friend sees.': 'اكتب الرمز المكوّن من 4 أحرف الذي يراه صديقك.', 'Best run': 'أفضل جولة', 'Race wins': 'مرات الفوز', 'This week': 'هذا الأسبوع', 'All time': 'كل الأوقات',
      'Leaderboards need an internet connection.': 'قوائم المتصدّرين تحتاج إلى اتصال بالإنترنت.', 'Most acorns in one solo run.': 'أكبر عدد من البلوط في جولة فردية واحدة.', 'Online races won against other players.': 'سباقات أونلاين فزت بها ضد لاعبين آخرين.', 'Resets every Monday.': 'تبدأ من جديد كل اثنين.',
      'No scores yet.': 'لا نتائج بعد.', 'Be the first!': 'كن الأول!', 'You ({x}) are #{n} with {n2}.': 'أنت ({x}) في المركز {n} برصيد {n2}.', 'Finish a run to get on the board.': 'أنهِ جولة لتظهر في القائمة.', 'Win an online race to get on the board.': 'فُز بسباق أونلاين لتظهر في القائمة.', 'Could not load the leaderboard.': 'تعذّر تحميل القائمة.', 'Try again in a moment.': 'حاول بعد لحظات.',
      'Connecting…': 'جارٍ الاتصال…', 'Finding the slope.': 'نبحث عن المنحدر.', 'Could not connect': 'تعذّر الاتصال', 'The race server did not answer.': 'خادم السباق لا يستجيب.', 'Check your internet and try again.': 'تحقق من الإنترنت ثم حاول مجددًا.',
      'Room is empty': 'الغرفة فارغة', 'Nobody is in room {x} right now.': 'لا أحد في الغرفة {x} الآن.', 'Check the code with your friend.': 'تأكد من الرمز مع صديقك.', 'Wait here': 'انتظر هنا',
      'host': 'المضيف', '{x} (you)': '{x} (أنت)', 'racing': 'في سباق', 'Start race': 'ابدأ السباق', 'Start (waiting for friends)': 'ابدأ (بانتظار الأصدقاء)', 'Waiting for the host to start…': 'بانتظار المضيف ليبدأ…', 'Mic on': 'الميكروفون يعمل', 'Mic off': 'الميكروفون مغلق', 'Everyone muted': 'الجميع مكتوم', 'Leave': 'مغادرة',
      'Your microphone is blocked.': 'الميكروفون محظور.', 'To talk, allow the microphone for Acorn Rush in your phone’s Settings, then tap 🎤 again.': 'لتتحدث، اسمح لتطبيق Acorn Rush باستخدام الميكروفون من إعدادات هاتفك، ثم اضغط 🎤 مجددًا.', 'Tap 🎤 to talk.': 'اضغط 🎤 لتتحدث.', 'Only friends in this room can hear you.': 'لا يسمعك إلا الأصدقاء في هذه الغرفة.',
      'Your room': 'غرفتك', 'Share this code with friends': 'شارك هذا الرمز مع أصدقائك', 'The room is full.': 'الغرفة ممتلئة.', 'voice unavailable': 'الصوت غير متاح', 'connecting…': 'جارٍ الاتصال…', 'Mute {x}': 'كتم {x}', 'Unmute {x}': 'إلغاء كتم {x}',
      'Looking for other squirrels…': 'نبحث عن سناجب أخرى…', 'Starting soon…': 'نبدأ قريبًا…', 'Cancel': 'إلغاء', '{x} (CPU)': '{x} (كمبيوتر)', 'You': 'أنت', 'Squirrel': 'سنجاب', 'Go!': 'انطلق!', 'Finished': 'وصلت', 'Place {n}/{n2}': 'المركز {n}/{n2}',
      'Finished!': 'وصلت!', 'Waiting for the others…': 'بانتظار الآخرين…', 'left': 'غادر', 'did not finish': 'لم يُكمل', 'You won!': 'فزت!', 'You came #{n}': 'حللت في المركز {n}', 'Race over': 'انتهى السباق', 'Race again': 'سباق آخر', 'Back to room': 'العودة إلى الغرفة',
      'You collected {n} acorns.': 'جمعت {n:acorn}.', 'They are in your shop.': 'أُضيفت إلى رصيدك.', 'Wins against other players count on the Race wins leaderboard.': 'الفوز على لاعبين آخرين يُحتسب في قائمة مرات الفوز.',
      'Microphone': 'الميكروفون', 'Mute everyone': 'كتم الجميع', 'Turn microphone off': 'إغلاق الميكروفون', 'Turn microphone on': 'تشغيل الميكروفون', 'Hear everyone again': 'سماع الجميع مجددًا', 'Voice chat is not available on this device': 'المحادثة الصوتية غير متاحة على هذا الجهاز', 'Microphone is blocked': 'الميكروفون محظور',
    },
  });
})();
