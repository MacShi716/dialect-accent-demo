# 口音打字与实时纠错 · 3D 演示站

浙江、湖南、四川、广东四个口音模式的打字纠错演示：一键切换模式，左右并排对比普通输入与口音纠错结果，并标出触发的规则。

- 纯静态站点：index.html、css/、js/、data/accent-data.json、assets/（AI 概念图）、vendor/three/（three.js，MIT）
- 数据：合法音节表来自 pypinyin（MIT），测试词与词频来自 jieba 词典（MIT），规则本身 CC0；不含 GPL 数据
- 候选词来自测试词表，不是完整输入法词库；句子级纠错只有浙江、湖南，且为预先算好的示例
- 本地预览：`python3 -m http.server 8000`
