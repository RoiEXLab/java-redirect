// Offline unit tests for the URL rewriting rules. Run with `npm test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import rules from '../redirect-rules.js';

const loadJson = file => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
const loadModuleJson = version => loadJson(rules.moduleMapFiles(version)[0]);
const rewriterFor = version => rules.needsModuleMaps(version)
  ? rules.createRewriter(version, ...rules.moduleMapFiles(version).map(file => rules.toModuleMap(loadJson(file))))
  : rules.createRewriter(version);

// [target version, source URL, expected URL]. Expected URLs were verified to exist.
const cases = [
  // README test URLs
  [8, 'https://docs.oracle.com/javase/7/docs/api/java/lang/String.html', 'https://docs.oracle.com/javase/8/docs/api/java/lang/String.html'],
  [9, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/control/Dialog.html', 'https://docs.oracle.com/javase/9/docs/api/javafx/scene/control/Dialog.html'],
  [10, 'https://docs.oracle.com/javase/6/docs/api/java/util/Map.Entry.html', 'https://docs.oracle.com/javase/10/docs/api/java/util/Map.Entry.html'],
  [11, 'https://docs.oracle.com/javase/8/docs/api/java/lang/String.html', 'https://docs.oracle.com/en/java/javase/11/docs/api/java.base/java/lang/String.html'],
  [11, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/control/Dialog.html', 'https://openjfx.io/javadoc/11/javafx.controls/javafx/scene/control/Dialog.html'],
  [17, 'https://docs.oracle.com/en/java/javase/11/docs/api/java.net.http/java/net/http/HttpClient.html', 'https://docs.oracle.com/en/java/javase/17/docs/api/java.net.http/java/net/http/HttpClient.html'],
  // new versions
  [27, 'https://docs.oracle.com/javase/8/docs/api/java/lang/String.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/lang/String.html'],
  [27, 'https://docs.oracle.com/en/java/javase/26/docs/api/java.base/java/util/List.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/util/List.html'],
  [27, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/control/Dialog.html', 'https://openjfx.io/javadoc/27/javafx.controls/javafx/scene/control/Dialog.html'],
  [27, 'https://docs.oracle.com/javafx/2/api/javafx/scene/Node.html', 'https://openjfx.io/javadoc/27/javafx.graphics/javafx/scene/Node.html'],
  [22, 'https://docs.oracle.com/javase/1.5.0/docs/api/java/util/HashMap.html', 'https://docs.oracle.com/en/java/javase/22/docs/api/java.base/java/util/HashMap.html'],
  // packages containing digits
  [21, 'https://docs.oracle.com/javase/8/docs/api/org/w3c/dom/Node.html', 'https://docs.oracle.com/en/java/javase/21/docs/api/java.xml/org/w3c/dom/Node.html'],
  [11, 'https://docs.oracle.com/javase/8/docs/api/javax/security/auth/x500/X500Principal.html', 'https://docs.oracle.com/en/java/javase/11/docs/api/java.base/javax/security/auth/x500/X500Principal.html'],
  // package summaries and fragments
  [25, 'https://docs.oracle.com/javase/8/docs/api/java/util/package-summary.html', 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/package-summary.html'],
  [25, 'https://docs.oracle.com/javase/8/docs/api/java/lang/String.html#length--', 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html#length--'],
  // JavaFX 2 -> Java 8's JavaFX docs
  [8, 'https://docs.oracle.com/javafx/2/api/javafx/scene/control/Accordion.html', 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/control/Accordion.html'],
  // JavaFX pages inside the Java 9/10 docs -> openjfx.io
  [11, 'https://docs.oracle.com/javase/9/docs/api/javafx/scene/AccessibleAction.html', 'https://openjfx.io/javadoc/11/javafx.graphics/javafx/scene/AccessibleAction.html'],
  [27, 'https://docs.oracle.com/javase/10/docs/api/javafx/scene/control/Dialog.html', 'https://openjfx.io/javadoc/27/javafx.controls/javafx/scene/control/Dialog.html'],
  // netscape.javascript: in the JDK until 25, only in JavaFX from 26
  [23, 'https://docs.oracle.com/javase/8/javafx/api/netscape/javascript/JSObject.html', 'https://docs.oracle.com/en/java/javase/23/docs/api/jdk.jsobject/netscape/javascript/JSObject.html'],
  [26, 'https://docs.oracle.com/javase/9/docs/api/netscape/javascript/JSObject.html', 'https://openjfx.io/javadoc/26/jdk.jsobject/netscape/javascript/JSObject.html'],
  [27, 'https://docs.oracle.com/en/java/javase/21/docs/api/jdk.jsobject/netscape/javascript/JSObject.html', 'https://openjfx.io/javadoc/27/jdk.jsobject/netscape/javascript/JSObject.html'],
  // http
  [27, 'http://docs.oracle.com/javase/7/docs/api/java/lang/Object.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/lang/Object.html'],
  // Broad coverage: every target version, source layout, many modules and page types.
  [8, 'https://docs.oracle.com/javase/1.5.0/docs/api/java/lang/Enum.html', 'https://docs.oracle.com/javase/8/docs/api/java/lang/Enum.html'], // Java 1.5 source
  [8, 'https://docs.oracle.com/javase/7/docs/api/java/nio/file/Files.html#walkFileTree(java.nio.file.Path,%20java.nio.file.FileVisitor)', 'https://docs.oracle.com/javase/8/docs/api/java/nio/file/Files.html#walkFileTree(java.nio.file.Path,%20java.nio.file.FileVisitor)'], // anchor with encoded characters
  [8, 'https://docs.oracle.com/javafx/2/api/javafx/scene/layout/BorderPane.html', 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/layout/BorderPane.html'], // JavaFX 2 -> Java 8 JavaFX docs
  [8, 'https://docs.oracle.com/javase/1.4.2/docs/api/java/util/regex/Pattern.html', 'https://docs.oracle.com/javase/8/docs/api/java/util/regex/Pattern.html'], // 1.4.2 source (docs offline, old links remain)
  [9, 'https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html', 'https://docs.oracle.com/javase/9/docs/api/java/util/Optional.html'], // flat -> flat
  [9, 'https://docs.oracle.com/javafx/2/api/javafx/animation/Timeline.html', 'https://docs.oracle.com/javase/9/docs/api/javafx/animation/Timeline.html'], // JavaFX 2 -> JavaFX inside Java 9 docs
  [9, 'https://docs.oracle.com/javase/8/docs/api/java/time/package-summary.html', 'https://docs.oracle.com/javase/9/docs/api/java/time/package-summary.html'], // package summary, flat
  [10, 'https://docs.oracle.com/javase/9/docs/api/java/lang/ProcessHandle.html', 'https://docs.oracle.com/javase/10/docs/api/java/lang/ProcessHandle.html'], // Java 9 source
  [10, 'https://docs.oracle.com/javase/8/javafx/api/javafx/stage/Stage.html', 'https://docs.oracle.com/javase/10/docs/api/javafx/stage/Stage.html'], // JavaFX 8 -> JavaFX inside Java 10 docs
  [10, 'https://docs.oracle.com/javase/9/docs/api/java/lang/StackWalker.StackFrame.html', 'https://docs.oracle.com/javase/10/docs/api/java/lang/StackWalker.StackFrame.html'], // nested class
  [11, 'https://docs.oracle.com/javase/10/docs/api/java/util/List.html', 'https://docs.oracle.com/en/java/javase/11/docs/api/java.base/java/util/List.html'], // Java 10 -> 11, first modular version
  [11, 'https://docs.oracle.com/javase/8/docs/api/java/sql/Connection.html', 'https://docs.oracle.com/en/java/javase/11/docs/api/java.sql/java/sql/Connection.html'], // java.sql
  [11, 'https://docs.oracle.com/javase/8/docs/api/java/util/logging/Logger.html', 'https://docs.oracle.com/en/java/javase/11/docs/api/java.logging/java/util/logging/Logger.html'], // java.logging
  [11, 'https://docs.oracle.com/javase/8/docs/api/com/sun/net/httpserver/HttpServer.html', 'https://docs.oracle.com/en/java/javase/11/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpServer.html'], // jdk.httpserver from flat docs
  [11, 'https://docs.oracle.com/javafx/2/api/javafx/fxml/FXMLLoader.html', 'https://openjfx.io/javadoc/11/javafx.fxml/javafx/fxml/FXMLLoader.html'], // javafx.fxml from JavaFX 2
  [12, 'https://docs.oracle.com/en/java/javase/11/docs/api/java.base/java/lang/String.html', 'https://docs.oracle.com/en/java/javase/12/docs/api/java.base/java/lang/String.html'], // modular -> modular
  [12, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/media/MediaPlayer.html', 'https://openjfx.io/javadoc/12/javafx.media/javafx/scene/media/MediaPlayer.html'], // javafx.media
  [13, 'https://docs.oracle.com/javase/8/docs/api/javax/naming/InitialContext.html', 'https://docs.oracle.com/en/java/javase/13/docs/api/java.naming/javax/naming/InitialContext.html'], // java.naming
  [13, 'https://docs.oracle.com/javase/8/docs/api/java/rmi/Remote.html', 'https://docs.oracle.com/en/java/javase/13/docs/api/java.rmi/java/rmi/Remote.html'], // java.rmi
  [13, 'https://docs.oracle.com/javase/9/docs/api/javafx/scene/web/WebView.html', 'https://openjfx.io/javadoc/13/javafx.web/javafx/scene/web/WebView.html'], // javafx.web from Java 9 docs
  [14, 'https://docs.oracle.com/javase/8/docs/api/javax/script/ScriptEngine.html', 'https://docs.oracle.com/en/java/javase/14/docs/api/java.scripting/javax/script/ScriptEngine.html'], // java.scripting
  [14, 'https://docs.oracle.com/javase/8/docs/api/java/lang/management/ManagementFactory.html', 'https://docs.oracle.com/en/java/javase/14/docs/api/java.management/java/lang/management/ManagementFactory.html'], // java.management
  [14, 'https://docs.oracle.com/en/java/javase/12/docs/api/java.base/java/lang/constant/ConstantDesc.html', 'https://docs.oracle.com/en/java/javase/14/docs/api/java.base/java/lang/constant/ConstantDesc.html'], // package added in 12
  [15, 'https://docs.oracle.com/javase/8/docs/api/javax/tools/JavaCompiler.html', 'https://docs.oracle.com/en/java/javase/15/docs/api/java.compiler/javax/tools/JavaCompiler.html'], // java.compiler
  [15, 'https://docs.oracle.com/javase/8/docs/api/java/lang/instrument/Instrumentation.html', 'https://docs.oracle.com/en/java/javase/15/docs/api/java.instrument/java/lang/instrument/Instrumentation.html'], // java.instrument
  [15, 'https://docs.oracle.com/javase/8/javafx/api/javafx/embed/swing/JFXPanel.html', 'https://openjfx.io/javadoc/15/javafx.swing/javafx/embed/swing/JFXPanel.html'], // javafx.swing
  [16, 'https://docs.oracle.com/javase/8/docs/api/java/util/prefs/Preferences.html', 'https://docs.oracle.com/en/java/javase/16/docs/api/java.prefs/java/util/prefs/Preferences.html'], // java.prefs
  [16, 'https://docs.oracle.com/javase/8/docs/api/org/ietf/jgss/GSSManager.html', 'https://docs.oracle.com/en/java/javase/16/docs/api/java.security.jgss/org/ietf/jgss/GSSManager.html'], // java.security.jgss
  [16, 'https://docs.oracle.com/en/java/javase/14/docs/api/java.base/java/lang/Record.html', 'https://docs.oracle.com/en/java/javase/16/docs/api/java.base/java/lang/Record.html'], // class added in 14 (preview)
  [17, 'https://docs.oracle.com/javase/8/docs/api/javax/sql/rowset/CachedRowSet.html', 'https://docs.oracle.com/en/java/javase/17/docs/api/java.sql.rowset/javax/sql/rowset/CachedRowSet.html'], // java.sql.rowset
  [17, 'https://docs.oracle.com/javase/8/docs/api/javax/xml/crypto/dsig/XMLSignature.html', 'https://docs.oracle.com/en/java/javase/17/docs/api/java.xml.crypto/javax/xml/crypto/dsig/XMLSignature.html'], // java.xml.crypto
  [17, 'https://docs.oracle.com/javase/8/docs/api/java/awt/datatransfer/Clipboard.html', 'https://docs.oracle.com/en/java/javase/17/docs/api/java.datatransfer/java/awt/datatransfer/Clipboard.html'], // java.datatransfer
  [17, 'https://docs.oracle.com/javase/9/docs/api/javafx/scene/control/skin/ButtonSkin.html', 'https://openjfx.io/javadoc/17/javafx.controls/javafx/scene/control/skin/ButtonSkin.html'], // package added in JavaFX 9
  [18, 'https://docs.oracle.com/javase/8/docs/api/com/sun/jdi/VirtualMachine.html', 'https://docs.oracle.com/en/java/javase/18/docs/api/jdk.jdi/com/sun/jdi/VirtualMachine.html'], // jdk.jdi
  [18, 'https://docs.oracle.com/javase/8/docs/api/com/sun/management/OperatingSystemMXBean.html', 'https://docs.oracle.com/en/java/javase/18/docs/api/jdk.management/com/sun/management/OperatingSystemMXBean.html'], // jdk.management
  [18, 'https://docs.oracle.com/javase/8/docs/api/javax/annotation/processing/Processor.html', 'https://docs.oracle.com/en/java/javase/18/docs/api/java.compiler/javax/annotation/processing/Processor.html'], // java.compiler, javax.annotation
  [18, 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/random/RandomGenerator.html', 'https://docs.oracle.com/en/java/javase/18/docs/api/java.base/java/util/random/RandomGenerator.html'], // package added in 17
  [19, 'https://docs.oracle.com/javase/8/docs/api/com/sun/source/tree/Tree.html', 'https://docs.oracle.com/en/java/javase/19/docs/api/jdk.compiler/com/sun/source/tree/Tree.html'], // jdk.compiler
  [19, 'https://docs.oracle.com/en/java/javase/11/docs/api/jdk.jfr/jdk/jfr/Event.html', 'https://docs.oracle.com/en/java/javase/19/docs/api/jdk.jfr/jdk/jfr/Event.html'], // jdk.jfr, jdk.* package from modular docs
  [19, 'https://docs.oracle.com/javase/8/docs/api/java/lang/Thread.State.html', 'https://docs.oracle.com/en/java/javase/19/docs/api/java.base/java/lang/Thread.State.html'], // nested enum
  [19, 'https://docs.oracle.com/javafx/2/api/javafx/beans/property/SimpleStringProperty.html', 'https://openjfx.io/javadoc/19/javafx.base/javafx/beans/property/SimpleStringProperty.html'], // javafx.base from JavaFX 2
  [20, 'https://docs.oracle.com/javase/9/docs/api/jdk/jshell/JShell.html', 'https://docs.oracle.com/en/java/javase/20/docs/api/jdk.jshell/jdk/jshell/JShell.html'], // jdk.jshell from Java 9 flat docs
  [20, 'https://docs.oracle.com/javase/8/docs/api/javax/print/PrintService.html', 'https://docs.oracle.com/en/java/javase/20/docs/api/java.desktop/javax/print/PrintService.html'], // java.desktop
  [20, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/canvas/GraphicsContext.html', 'https://openjfx.io/javadoc/20/javafx.graphics/javafx/scene/canvas/GraphicsContext.html'], // javafx.graphics
  [21, 'https://docs.oracle.com/en/java/javase/20/docs/api/java.base/java/lang/foreign/MemorySegment.html', 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/foreign/MemorySegment.html'], // package added in 19 (preview)
  [21, 'https://docs.oracle.com/javase/8/docs/api/java/util/package-tree.html', 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/package-tree.html'], // package tree page
  [21, 'https://docs.oracle.com/javase/8/docs/api/java/lang/class-use/String.html', 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/class-use/String.html'], // class-use page
  [22, 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ScopedValue.html', 'https://docs.oracle.com/en/java/javase/22/docs/api/java.base/java/lang/ScopedValue.html'], // class added in 21 (preview)
  [22, 'https://docs.oracle.com/javase/8/javafx/api/javafx/collections/ObservableList.html', 'https://openjfx.io/javadoc/22/javafx.base/javafx/collections/ObservableList.html'], // javafx.base from JavaFX 8
  [23, 'https://docs.oracle.com/en/java/javase/22/docs/api/java.base/java/lang/foreign/Arena.html', 'https://docs.oracle.com/en/java/javase/23/docs/api/java.base/java/lang/foreign/Arena.html'], // modular -> modular, 22 -> 23
  [24, 'https://docs.oracle.com/javase/8/javafx/api/netscape/javascript/JSObject.html', 'https://docs.oracle.com/en/java/javase/24/docs/api/jdk.jsobject/netscape/javascript/JSObject.html'], // in both JDK and JavaFX in 24: prefers the JDK
  [24, 'https://docs.oracle.com/en/java/javase/23/docs/api/java.base/java/lang/classfile/ClassFile.html', 'https://docs.oracle.com/en/java/javase/24/docs/api/java.base/java/lang/classfile/ClassFile.html'], // package added in 22 (preview)
  [25, 'https://docs.oracle.com/javase/9/docs/api/javafx/scene/control/TableView.html', 'https://openjfx.io/javadoc/25/javafx.controls/javafx/scene/control/TableView.html'], // JavaFX from Java 9 docs -> openjfx 25
  [25, 'https://docs.oracle.com/en/java/javase/24/docs/api/java.base/java/util/Map.Entry.html', 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.Entry.html'], // nested class, modular -> modular
  [26, 'https://docs.oracle.com/javase/7/docs/api/java/util/Collections.html#sort(java.util.List)', 'https://docs.oracle.com/en/java/javase/26/docs/api/java.base/java/util/Collections.html#sort(java.util.List)'], // old-style anchor
  [26, 'https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpRequest.html', 'https://docs.oracle.com/en/java/javase/26/docs/api/java.net.http/java/net/http/HttpRequest.html'], // java.net.http
  [26, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/web/WebEngine.html', 'https://openjfx.io/javadoc/26/javafx.web/javafx/scene/web/WebEngine.html'], // javafx.web from JavaFX 8
  [27, 'https://docs.oracle.com/javase/1.4.2/docs/api/java/io/File.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/io/File.html'], // 1.4.2 source
  [27, 'https://docs.oracle.com/javase/1.3/docs/api/java/util/Vector.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/util/Vector.html'], // 1.3 source (docs offline, old links remain)
  [27, 'https://docs.oracle.com/javafx/2/api/javafx/scene/chart/LineChart.html', 'https://openjfx.io/javadoc/27/javafx.controls/javafx/scene/chart/LineChart.html'], // javafx.controls from JavaFX 2
  [27, 'https://docs.oracle.com/javase/8/javafx/api/javafx/scene/paint/Color.html', 'https://openjfx.io/javadoc/27/javafx.graphics/javafx/scene/paint/Color.html'], // javafx.graphics from JavaFX 8
  [27, 'https://docs.oracle.com/en/java/javase/26/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpServer.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpServer.html'], // jdk module, modular -> modular
  [27, 'https://docs.oracle.com/javase/8/docs/api/javax/security/auth/kerberos/KerberosPrincipal.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.security.jgss/javax/security/auth/kerberos/KerberosPrincipal.html'], // javax package in java.security.jgss
  [27, 'http://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/String.html', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/lang/String.html'], // http, modular source
  [27, 'https://docs.oracle.com/javase/8/docs/api/java/util/Map.Entry.html#getKey--', 'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/util/Map.Entry.html#getKey--'], // nested class with anchor
  [27, 'https://docs.oracle.com/javase/10/docs/api/javafx/fxml/FXML.html', 'https://openjfx.io/javadoc/27/javafx.fxml/javafx/fxml/FXML.html'], // annotation, JavaFX from Java 10 docs
];

for (const [version, source, expected] of cases) {
  test(`Java ${version}: ${source}`, () => {
    assert.equal(rewriterFor(version)(source), expected);
  });
}

test('pages that are as new as the target or not Javadoc pages stay unchanged', () => {
  const unchanged = {
    8: ['https://docs.oracle.com/javase/9/docs/api/java/lang/String.html'],
    17: [
      'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/String.html',
      'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html',
    ],
    27: [
      'https://docs.oracle.com/en/java/javase/27/docs/api/java.base/java/lang/String.html',
      'https://docs.oracle.com/javase/tutorial/index.html',
      'https://docs.oracle.com/en/java/javase/21/index.html',
      // package no longer in the JDK or JavaFX: no pointless rewrite
      'https://docs.oracle.com/javase/8/docs/api/org/omg/CORBA/ORB.html',
      'https://docs.oracle.com/en/java/javase/11/docs/api/jdk.javadoc/com/sun/javadoc/Doc.html',
    ],
  };
  for (const [version, urls] of Object.entries(unchanged)) {
    const rewrite = rewriterFor(Number(version));
    for (const url of urls) assert.equal(rewrite(url), url, `Java ${version}: ${url}`);
  }
});

test('every package of every module map is rewritten to its module', () => {
  const javaFxModules = loadJson('json/modules-javafx.json');
  for (const version of rules.SUPPORTED_VERSIONS.filter(rules.needsModuleMaps)) {
    const rewrite = rewriterFor(version);
    const jdk = loadModuleJson(version);
    const jdkPackages = new Set(jdk.map(e => e.package));
    const expectations = [
      ...jdk.map(e => [e, `https://docs.oracle.com/en/java/javase/${version}/docs/api/`]),
      ...javaFxModules.filter(e => !jdkPackages.has(e.package)).map(e => [e, `https://openjfx.io/javadoc/${version}/`]),
    ];
    for (const [{ package: pkg, module }, base] of expectations) {
      const path = pkg.replace(/\./g, '/');
      const source = `https://docs.oracle.com/javase/8/docs/api/${path}/package-summary.html`;
      assert.equal(rewrite(source), `${base}${module}/${path}/package-summary.html`, `Java ${version}: ${pkg}`);
    }
  }
});

test('versions', () => {
  assert.equal(rules.LATEST_VERSION, Math.max(...rules.SUPPORTED_VERSIONS));
  assert.deepEqual(rules.SUPPORTED_VERSIONS, [...rules.SUPPORTED_VERSIONS].sort((a, b) => b - a));
  assert.equal(rules.parseVersion(undefined), rules.LATEST_VERSION);
  assert.equal(rules.parseVersion('default'), rules.LATEST_VERSION);
  assert.equal(rules.parseVersion('17'), 17);
  assert.equal(rules.parseVersion('99'), rules.LATEST_VERSION);
  for (const version of rules.SUPPORTED_VERSIONS) {
    assert.equal(typeof rules.createRewriter(version), 'function');
  }
  assert.throws(() => rules.createRewriter(rules.LATEST_VERSION + 1));
});

test('the module maps of every modular version exist', () => {
  for (const version of rules.SUPPORTED_VERSIONS.filter(rules.needsModuleMaps)) {
    const [jdk, javaFx] = rules.moduleMapFiles(version).map(loadJson);
    assert.ok(jdk.length > 200, `Java ${version} has ${jdk.length} packages`);
    assert.ok(javaFx.length > 30, `JavaFX has ${javaFx.length} packages`);
    assert.ok([...jdk, ...javaFx].every(e => typeof e.package === 'string' && typeof e.module === 'string'));
  }
});
