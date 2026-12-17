export function platformGuide(platform: string): string {
  switch (platform) {
    case "抖音":
      return "抖音：竖屏。前三秒是钩子。口播要能念出来。标签少。若是短剧，script 写对白，caption 写发布文案。";
    case "视频号":
      return "视频号：标题把事情说完整，适合转到群里。可以比抖音稍长。";
    case "小红书":
      return "小红书：标题具体，正文分段，给收藏的人一个可以带走的方法。不要把口播稿直接当笔记。";
    case "X":
      return "X：一条能看完，或最多 6 条线程。每条单独成立。少用标签。";
    case "LinkedIn":
      return "LinkedIn：短段落，专业，少表情。不要写成广告传单。";
    case "Facebook":
      return "Facebook：一段能被转发的话，加上视频里要说的内容。";
    case "YouTube":
      return "YouTube：title 是视频标题，caption 是说明，script 是脚本。说明的前两行要能独立看懂。";
    case "Instagram":
      return "Instagram：coverLine 是画面上的短句，script 是口播，caption 是配文。";
    case "TikTok":
      return "TikTok：用这个账号设定的语言。开头就要有动作或冲突。不要假设某首热门音乐，除非材料里写了歌名。";
    default:
      return `${platform}：按这个平台平时的阅读习惯写，不要把其他平台的文案原样贴过来。`;
  }
}
