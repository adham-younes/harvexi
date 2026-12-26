# تشغيل Harvexi محليًا باستخدام Docker وCodex

يشغّل Compose تطبيق Next.js داخل حاوية ويب. تشغّل Docker MCP Gateway حاوية فحص قصيرة العمر عند طلب إحدى الأداتين في Codex. لا تدخل البوابة في مسار زيارات المستخدمين. تبقى قاعدة البيانات خارج الحاويات.

## نسخة التشغيل

- بُنيت ملفات الويب من شجرة Git ‏`b0b129f4f812da04e2b3b61db0dc09149061fbb6` المطابقة لإصدار ٢٦ ديسمبر ٢٠٢٦. لم تُعدّل شيفرة المنصة تحت `web/` لتشغيلها داخل الحاوية.
- يثبّت [Dockerfile](../Dockerfile) صورة Node 26.12.1 بمعرّف محتواها متعدّد المعماريات. يختار Docker المعمارية المناسبة. تُثبّت الحزم بواسطة `npm ci` من [ملف القفل](../web/package-lock.json) مع تعطيل سكربتات التثبيت. مرحلة الاختبار والبناء تعمل دون شبكة بعد تنزيل الحزم.
- اختُبر Linux ARM64 على Mac بمعالج Apple Silicon. تحتاج معمارية AMD64 إلى جولة اختبار مستقلة. قد تتغيّر الصور الخارجية واستجابة قاعدة البيانات. النشر الحالي على AWS Amplify يبني من المصدر، ولا يسحب هذه الصورة المحلية.
- على هذا الجهاز استُخدم Docker CLI 29.10.2 وEngine 29.5.2 وBuildx 0.39.1 وCompose 5.8.1 وColima 0.10.3. الجهاز الافتراضي باسم `harvexi` مع نواتين و٣ جيجا ذاكرة وقرص افتراضي قابل للنمو حتى ٢٤ جيجا دون مشاركة المجلد المنزلي. لا توجد خدمة لبدء التشغيل التلقائي عند تسجيل الدخول.

## تشغيل الويب

نفّذ الأوامر من جذر المستودع على جهاز يملك Docker Engine محليًا وCompose وBuildx. افحص `docker context show` أولًا. على هذا الماك يمكنك بدء المحرّك بعد إيقافه باستخدام `colima start --profile harvexi`. لإعداد ملف جديد على Mac مماثل فقط استخدم الأمر التالي.

```sh
colima start --profile harvexi --cpu 2 --memory 3 --disk 24 --runtime docker --vm-type vz --mount none --ssh-config=false
```

إذا كانت الحاوية مبنية وموجودة، تكفي أوامر التشغيل والفحص التالية.

```sh
docker compose start web
docker compose ps
python3 checks/domain-parity.py local
```

لأول بناء أو بعد تغيير الكود، جهّز خارج المستودع ملفًا خاصًا يتضمّن فقط `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_ANON_KEY` بصيغة `NAME=value` سطرًا لكل متغيّر. استخدم مفتاح نشر المتصفح أو مفتاح anon. لا تضف مفاتيح إدارية. مرّر مسار الملف عبر `HARVEXI_PUBLIC_ENV` أو عرّف المتغيّرين في جلسة الطرفية. بعد ذلك شغّل ما يلي.

```sh
containers/web.sh up
python3 checks/domain-parity.py local
```

شغّل [الخريطة المحلية](http://127.0.0.1:3973/map?lang=ar) أو [الرئيسية](http://127.0.0.1:3973/). الإعداد الافتراضي يستمع على عنوان الجهاز المحلي فقط. الحد الأقصى لذاكرة حاوية الويب ٧٦٨ ميبيبايت. ينفّذ `containers/web.sh build` البناء فقط. تحسب الأداة بصمة لمتغيّري المتصفح لتحديث طبقة البناء عند تغييرهما. تجنّب تشغيل `docker compose config` مع متغيّرات معرّفة في الطرفية عند مشاركة الشاشة، واستخدم `docker compose config --quiet` للتحقق دون طباعة الإعدادات.

**استعملت النسخة المحلية المختبرة اتصال المتصفح المعتمد لنفس مشروع Supabase الذي تستخدمه المنصة القديمة.** عند دخولك بحساب حقيقي يمكن لأي حفظ أو حذف أن ينعكس على بياناته الفعلية. استخدم مشروعًا مستقلًا لاختبارات الكتابة. تُضمّن Next.js إعدادات المتصفح العامة في البناء، فلا تستخدم أسرارًا ولا تنشر الصور في سجل حاويات خارجي. لم نضع ملفات البيئة داخل صورة الويب. تظل مفاتيح الطقس والذكاء الاصطناعي وطلب الرصد الجديد خارج هذا الإعداد.

## تشغيل الاختبارات محليًا

```sh
docker compose --profile tools build checks
docker compose --profile tools run --rm -T --no-deps checks
```

يُشغّل الأمر الأخير اختبارات الحاوية من دون شبكة مع نظام ملفات للقراءة فقط. أعد بناء صورة الفحص عند تحديث المصدر أو الاختبارات. يشير الوسم المحلي `harvexi-checks:local` إلى آخر صورة بنيتها. اختُبر فحص المتصفح باستخدام `python3 checks/field-preview.py http://127.0.0.1:3973` بعد ضبط متغيّري المتصفح في الجلسة وتوفير Playwright. يعترض الفحص طلب تسجيل الدخول محليًا، ولا يثبت صحة الحساب أو وصول البريد.

## إعداد Docker MCP على جهاز آخر

استخدم [بوابة Docker MCP](https://github.com/docker/mcp-gateway) بعد التحقق من مصدر الملف وتوافقه مع المعمارية. على هذا الماك ثُبّت ملحق Docker المستقل [v0.44.3](https://github.com/docker/mcp-gateway/releases/tag/v0.44.3) المعلّم كإصدار تجريبي في مستودع مؤرشف. بصمة أرشيف Darwin ARM64 هي `93aa84cd5a927ca96ffc71a7bbb6d0d7449901382d138d161244bdccbd2c5d15`. راجع حالة الدعم والتحديثات قبل تعميمه. يمكن لمستخدم Docker Desktop الاستفادة من [الملحق المدمج](https://docs.docker.com/ai/mcp-catalog-and-toolkit/toolkit/) بعد التحقق من خيارات نسخته.

يتطلب هذا المثال Codex CLI وملحق Docker MCP ومحركًا محليًا. نفّذه مرة واحدة لكل جهاز بعد بناء صورة الفحص. استخدم سياق المحرك المحلي الصحيح. يحتاج تشغيل الملحق المستقل إلى `DOCKER_MCP_IN_CONTAINER=1` في هذا الإعداد. عند إعداد بوابة مشتركة مع مشروعات أخرى راجع أثر تعطيل الأدوات الديناميكية عليها قبل تنفيذ الأمر. لا تستبدل إدخال Codex موجودًا.

```sh
mkdir -p "$HOME/.docker/mcp/catalogs"
install -m 600 containers/harvexi.yaml "$HOME/.docker/mcp/catalogs/harvexi.yaml"
DOCKER_MCP_IN_CONTAINER=1 docker mcp feature disable dynamic-tools
codex mcp add docker-harvexi \
  --env DOCKER_MCP_IN_CONTAINER=1 --env "DOCKER_CONTEXT=$(docker context show)" \
  --env "PATH=$(dirname "$(command -v docker)"):/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" \
  -- "$(command -v docker)" mcp gateway run --catalog=harvexi.yaml --servers=harvexi \
  --tools=harvexi_environment,harvexi_tests --transport=stdio --secrets=/dev/null \
  --memory=768mb --cpus=1 --watch=false --log-calls=false --verbose=false
python3 checks/docker-mcp.py
```

يسجّل Codex البوابة للمستخدم الحالي. قد تتطلّب الجلسة المفتوحة بدء محادثة جديدة أو إعادة فتح Codex لرؤية الأدوات. يفحص السكربت إعداد التسجيل ويطلب قائمة الأدوات ويستدعيهما باستخدام MCP.

| الأداة | النتيجة |
|---|---|
| `harvexi_environment` | إصدار Node وNext.js ومعمارية التشغيل وبصمة ملف الاعتماديات وعدد ملفات الاختبار |
| `harvexi_tests` | عدد الاختبارات وحالات النجاح والفشل والتخطي في الصورة المبنية |

لا تستقبل الأداتان أوامر من المستخدم أو مسارات ملفات. لا توجد مشاركة لمقبس Docker أو ملفات الجهاز أو بيانات اتصال Supabase مع حاوية الفحص. تتواصل البوابة عبر stdio دون منفذ HTTP. تشغّل البوابة الحاويات مباشرة بإعدادات منفصلة عن خدمة الفحص في Compose.

## الإيقاف واستعادة الموارد

```sh
docker compose stop web
colima stop --profile harvexi
```

الأمر الثاني خاص بهذه البيئة على الماك ويوقف حاوياتها. لا يحذف الصور. لإلغاء تسجيل البوابة من Codex فقط استخدم `codex mcp remove docker-harvexi`. حافظ على ملفات مشروعك ومجلدات Docker الأخرى.
